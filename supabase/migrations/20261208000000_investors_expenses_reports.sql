-- ============================================================================
-- Wendish Global Limited (OreLedger)
-- Phase 3: investors.   Phase 4: expenses and reports.
--
-- Run after 20261207000000_invoice_anyone_paid_by.sql. Safe to run twice.
--
-- Rules kept in the database:
--   * Every investment gets an invoice for the money the investor brings in.
--   * A payout cannot be more than what is due on it.
--   * Principal handed back cannot be more than the investor actually paid in.
--   * A payout is marked paid, and an investment closed, by the payments themselves.
-- ============================================================================

-- Invoices now also show which investment they belong to.
create or replace view public.invoice_summary
with (security_invoker = true)
as
select
  i.id,
  i.invoice_no,
  i.kind,
  i.party_id,
  p.name as party_name,
  i.lot_id,
  l.lot_no,
  i.sale_id,
  i.issue_date,
  i.due_date,
  i.status,
  i.notes,
  i.voided_at,
  i.void_reason,
  i.created_at,
  (case when i.kind in ('buyout_settlement', 'raw_purchase') or i.pays_out then 'out' else 'in' end)::public.payment_direction as direction,
  coalesce(it.total, 0) as total,
  coalesce(pay.paid, 0) as paid,
  coalesce(it.total, 0) - coalesce(pay.paid, 0) as balance,
  i.investment_id,
  i.pays_out
from public.invoices i
join public.parties p on p.id = i.party_id
left join public.lots l on l.id = i.lot_id
left join (
  select invoice_id, sum(amount) as total
  from public.invoice_items
  group by invoice_id
) it on it.invoice_id = i.id
left join (
  select invoice_id, sum(amount) as paid
  from public.payments
  where voided_at is null
  group by invoice_id
) pay on pay.invoice_id = i.id;

alter table public.expenses
  add column if not exists method text default 'cash' check (method in ('transfer', 'cash', 'pos', 'cheque', 'other')),
  add column if not exists reference text;


-- ---------------------------------------------------------------------------
-- Creating an investment (and its invoice) in one step
-- p_lots: ["lot uuid", ...]     p_schedule: [{"period_start","period_end","due_date","amount_due"}]
-- ---------------------------------------------------------------------------
create or replace function public.create_investment(
  p_investor uuid,
  p_amount numeric,
  p_start date,
  p_end date,
  p_purpose text,
  p_return_type public.return_type,
  p_rate_pct numeric,
  p_rate_period public.rate_period,
  p_profit_share_pct numeric,
  p_payout_frequency public.payout_frequency,
  p_notes text,
  p_lots jsonb,
  p_schedule jsonb
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
  v_no text;
  v_invoice uuid;
begin
  insert into public.investments (
    investor_id, amount, start_date, end_date, purpose, return_type,
    rate_pct, rate_period, profit_share_pct, payout_frequency, notes
  )
  values (
    p_investor, p_amount, p_start, p_end, nullif(trim(p_purpose), ''), p_return_type,
    p_rate_pct, p_rate_period, p_profit_share_pct, p_payout_frequency, nullif(trim(p_notes), '')
  )
  returning id, investment_no into v_id, v_no;

  insert into public.investment_lots (investment_id, lot_id)
  select v_id, (x.value #>> '{}')::uuid
  from jsonb_array_elements(coalesce(p_lots, '[]'::jsonb)) as x
  on conflict do nothing;

  insert into public.dividends (investment_id, period_start, period_end, due_date, amount_due)
  select v_id, s.period_start, s.period_end, s.due_date, s.amount_due
  from jsonb_to_recordset(coalesce(p_schedule, '[]'::jsonb))
    as s(period_start date, period_end date, due_date date, amount_due numeric);

  insert into public.invoices (kind, party_id, investment_id, issue_date, status, notes)
  values ('investment', p_investor, v_id, p_start, 'issued', nullif(trim(p_purpose), ''))
  returning id into v_invoice;

  insert into public.invoice_items (invoice_id, sort_order, description, quantity, unit, unit_price)
  values (v_invoice, 1, 'Investment ' || v_no || ': money invested with Wendish Global', 1, null, p_amount);

  return v_id;
end;
$$;

revoke all on function public.create_investment(uuid, numeric, date, date, text, public.return_type, numeric, public.rate_period, numeric, public.payout_frequency, text, jsonb, jsonb) from public;
grant execute on function public.create_investment(uuid, numeric, date, date, text, public.return_type, numeric, public.rate_period, numeric, public.payout_frequency, text, jsonb, jsonb) to authenticated;


-- ---------------------------------------------------------------------------
-- Payments to and from investors
-- ---------------------------------------------------------------------------
create or replace function public.check_investor_payment()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  d record;
  inv record;
  v_paid numeric;
  v_in numeric;
  v_back numeric;
begin
  -- Money in on an investment invoice: remember which investment it is for.
  if new.invoice_id is not null and new.investment_id is null then
    select investment_id into new.investment_id from public.invoices where id = new.invoice_id;
  end if;

  -- A payout (dividend).
  if new.dividend_id is not null then
    select dv.*, i.investor_id into d
    from public.dividends dv join public.investments i on i.id = dv.investment_id
    where dv.id = new.dividend_id;
    if not found or d.status = 'void' then
      raise exception 'This payout is void or missing.';
    end if;
    if new.direction <> 'out' then
      raise exception 'A payout is money going out to the investor.';
    end if;
    select coalesce(sum(amount), 0) into v_paid
    from public.payments where dividend_id = new.dividend_id and voided_at is null;
    if new.amount > d.amount_due - v_paid + 0.004 then
      raise exception 'That is more than what is left on this payout (% left).', d.amount_due - v_paid;
    end if;
    new.investment_id := d.investment_id;
    new.party_id := coalesce(new.party_id, d.investor_id);
    return new;
  end if;

  -- Principal handed back: money out on an investment, not on an invoice or payout.
  if new.investment_id is not null and new.invoice_id is null and new.direction = 'out' then
    select * into inv from public.investments where id = new.investment_id;
    if not found or inv.voided_at is not null then
      raise exception 'This investment is void or missing.';
    end if;
    select coalesce(sum(amount), 0) into v_in
    from public.payments
    where investment_id = new.investment_id and direction = 'in' and voided_at is null;
    select coalesce(sum(amount), 0) into v_back
    from public.payments
    where investment_id = new.investment_id and direction = 'out' and dividend_id is null and voided_at is null;
    if new.amount > v_in - v_back + 0.004 then
      raise exception 'Only % of this investment has been paid in and not yet handed back.', v_in - v_back;
    end if;
    new.party_id := coalesce(new.party_id, inv.investor_id);
  end if;

  return new;
end;
$$;

drop trigger if exists payments_investor_check on public.payments;
create trigger payments_investor_check
before insert on public.payments
for each row execute function public.check_investor_payment();


create or replace function public.refresh_investment()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_dividend uuid := coalesce(new.dividend_id, old.dividend_id);
  v_investment uuid := coalesce(new.investment_id, old.investment_id);
  v_paid numeric;
  v_in numeric;
  v_back numeric;
begin
  if v_dividend is not null then
    select coalesce(sum(amount), 0) into v_paid
    from public.payments where dividend_id = v_dividend and voided_at is null;
    update public.dividends
    set status = (case when v_paid >= amount_due - 0.004 and v_paid > 0 then 'paid' else 'due' end)::public.dividend_status
    where id = v_dividend and status <> 'void';
  end if;

  if v_investment is not null then
    select coalesce(sum(amount), 0) into v_in
    from public.payments where investment_id = v_investment and direction = 'in' and voided_at is null;
    select coalesce(sum(amount), 0) into v_back
    from public.payments
    where investment_id = v_investment and direction = 'out' and dividend_id is null and voided_at is null;
    update public.investments
    set status = (case when v_in > 0 and v_back >= v_in - 0.004 then 'closed' else 'active' end)::public.investment_status
    where id = v_investment and voided_at is null and status in ('active', 'closed');
  end if;
  return null;
end;
$$;

drop trigger if exists payments_refresh_investment on public.payments;
create trigger payments_refresh_investment
after insert or update on public.payments
for each row execute function public.refresh_investment();


-- ---------------------------------------------------------------------------
-- One line per investment, with the money so far
-- ---------------------------------------------------------------------------
create or replace view public.investment_summary
with (security_invoker = true)
as
select
  i.id,
  i.investment_no,
  i.investor_id,
  p.name as investor_name,
  i.amount,
  i.start_date,
  i.end_date,
  i.purpose,
  i.return_type,
  i.rate_pct,
  i.rate_period,
  i.profit_share_pct,
  i.payout_frequency,
  i.status,
  i.notes,
  i.voided_at,
  i.void_reason,
  i.created_at,
  inv.id as invoice_id,
  inv.invoice_no,
  coalesce(pay.paid_in, 0) as paid_in,
  coalesce(pay.principal_back, 0) as principal_back,
  coalesce(pay.payouts_paid, 0) as payouts_paid,
  coalesce(dv.payouts_total, 0) as payouts_total,
  coalesce(dv.due_now, 0) - coalesce(pay.paid_on_due, 0) as due_now,
  dv.next_due
from public.investments i
join public.parties p on p.id = i.investor_id
left join lateral (
  select x.id, x.invoice_no from public.invoices x
  where x.investment_id = i.id and x.kind = 'investment' and x.voided_at is null
  order by x.created_at limit 1
) inv on true
left join lateral (
  select
    sum(amount) filter (where direction = 'in') as paid_in,
    sum(amount) filter (where direction = 'out' and dividend_id is null) as principal_back,
    sum(amount) filter (where direction = 'out' and dividend_id is not null) as payouts_paid,
    sum(amount) filter (where direction = 'out' and dividend_id in (
      select d2.id from public.dividends d2
      where d2.investment_id = i.id and d2.status = 'due' and d2.due_date <= current_date
    )) as paid_on_due
  from public.payments
  where investment_id = i.id and voided_at is null
) pay on true
left join lateral (
  select
    sum(amount_due) filter (where status <> 'void') as payouts_total,
    sum(amount_due) filter (where status = 'due' and due_date <= current_date) as due_now,
    min(due_date) filter (where status = 'due') as next_due
  from public.dividends
  where investment_id = i.id
) dv on true;

grant select on public.investment_summary, public.invoice_summary to authenticated;

notify pgrst, 'reload schema';


-- ---------------------------------------------------------------------------
-- Investor money stays hidden from anyone without the Investors section,
-- even where it passes through invoices and payments.
-- ---------------------------------------------------------------------------
drop policy if exists invoices_investor_only on public.invoices;
create policy invoices_investor_only on public.invoices
as restrictive for all to authenticated
using (investment_id is null or public.has_access('investors'))
with check (investment_id is null or public.has_access('investors'));

drop policy if exists payments_investor_only on public.payments;
create policy payments_investor_only on public.payments
as restrictive for all to authenticated
using (investment_id is null or public.has_access('investors'))
with check (investment_id is null or public.has_access('investors'));

notify pgrst, 'reload schema';
