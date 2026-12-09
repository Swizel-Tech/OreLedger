-- ============================================================================
-- Wendish Global Limited (OreLedger)
-- Goods in: costs per delivery, buying only some of the separated minerals,
-- goods price per tonne.  Investors: flexible profit.  Minerals: zircon.
--
-- Run after 20261208000000_investors_expenses_reports.sql. Safe to run twice.
-- ============================================================================

-- 1. Zircon can come out of separation.
update public.minerals set can_be_output = true, is_active = true where lower(name) = 'zircon';
insert into public.minerals (name, symbol, can_be_input, can_be_output, is_waste)
select 'Zircon', 'Zr', false, true, false
where not exists (select 1 from public.minerals where lower(name) = 'zircon');


-- 2. What Wendish paid for goods it bought itself, per tonne (e.g. 38,000 a tonne).
alter table public.lots add column if not exists goods_price_per_tonne numeric(14,2) check (goods_price_per_tonne >= 0);


-- 3. Costs on a delivery (transport, loading, road fees, levies) are saved as
--    expenses tied to that delivery. Someone who can record goods in may add and
--    see those, without being given the whole Expenses section.
drop policy if exists expenses_feature on public.expenses;
create policy expenses_feature on public.expenses
as restrictive for all to authenticated
using (public.has_access('expenses') or (lot_id is not null and public.has_access('lots')))
with check (public.has_access('expenses') or (lot_id is not null and public.has_access('lots')));


-- 4. Wendish may buy only SOME of the separated minerals. Only the ones marked
--    "Wendish buys" (destination = company_stock) count as bought and enter stock.
create or replace view public.lot_settlement_summary
with (security_invoker = true)
as
select
  l.id as lot_id,
  l.lot_no,
  l.settlement,
  l.customer_id,
  l.net_kg,
  round(l.net_kg / 1000.0, 3) as net_tonnes,
  l.separation_rate_per_tonne,
  l.separation_fee_waived,
  l.separation_fee,

  case
    when l.settlement = 'company_buyout' then coalesce(o.outputs_value, 0)
    when l.settlement = 'raw_buyout' then l.raw_buy_amount
    else 0
  end as purchase_value,

  case
    when l.settlement = 'separation_fee' then l.separation_fee
    else 0
  end as customer_owes,

  case
    when l.settlement = 'company_buyout' then coalesce(o.outputs_value, 0) - l.separation_fee
    when l.settlement = 'raw_buyout' then l.raw_buy_amount
    else 0
  end as company_owes

from public.lots l

left join (
  select
    lot_id,
    sum(buy_amount) as outputs_value
  from public.lot_outputs
  where voided_at is null
    and destination = 'company_stock'
  group by lot_id
) o on o.lot_id = l.id

where l.voided_at is null;

create or replace function public.create_lot_invoice(p_lot uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  l record;
  v_id uuid;
  v_mineral text;
  v_priced int;
  v_unpriced int;
  v_value numeric;
  v_tonnes text;
  v_fee_line text;
begin
  select * into l from public.lots where id = p_lot;

  if not found then
    raise exception 'Delivery not found.';
  end if;
  if l.voided_at is not null then
    raise exception 'This delivery is void.';
  end if;
  if l.settlement is null then
    raise exception 'Choose how this delivery settles first.';
  end if;
  if l.settlement = 'company_own' then
    raise exception 'Wendish stock is not invoiced.';
  end if;

  select id into v_id from public.invoices where lot_id = p_lot and voided_at is null limit 1;
  if found then
    return v_id;
  end if;

  select name into v_mineral from public.minerals where id = l.input_mineral_id;
  v_tonnes := to_char(l.net_kg / 1000.0, 'FM999,990.000');
  v_fee_line := 'Separation of ' || v_tonnes || ' tonnes of ' || v_mineral || ' at '
    || to_char(l.separation_rate_per_tonne, 'FM999,999,999,990.00') || ' per tonne';

  if l.settlement = 'separation_fee' then
    if l.separation_fee <= 0 then
      raise exception 'There is no fee to invoice on this delivery (waived or zero rate).';
    end if;

    insert into public.invoices (kind, party_id, lot_id, status)
    values ('separation_fee', l.customer_id, p_lot, 'issued')
    returning id into v_id;

    insert into public.invoice_items (invoice_id, sort_order, description, quantity, unit, unit_price)
    values (v_id, 1, v_fee_line, 1, 'lot', l.separation_fee);

  elsif l.settlement = 'company_buyout' then
    -- Only the minerals Wendish is buying. The rest go back to the customer.
    select
      count(*) filter (where lo.buy_price_per_kg is not null),
      count(*) filter (where lo.buy_price_per_kg is null),
      coalesce(sum(lo.buy_amount), 0)
    into v_priced, v_unpriced, v_value
    from public.lot_outputs lo
    join public.minerals m on m.id = lo.mineral_id
    where lo.lot_id = p_lot and lo.voided_at is null and not m.is_waste
      and lo.destination = 'company_stock';

    if v_priced + v_unpriced = 0 then
      raise exception 'Mark at least one separated mineral as bought by Wendish first.';
    end if;
    if v_unpriced > 0 then
      raise exception 'Set a buy price on every mineral Wendish is buying first.';
    end if;
    if abs(v_value - l.separation_fee) < 0.005 then
      raise exception 'The minerals bought are worth exactly the separation fee, so nothing is owed either way.';
    end if;

    if v_value > l.separation_fee then
      -- Wendish owes the customer: minerals bought, less the fee.
      insert into public.invoices (kind, party_id, lot_id, status)
      values ('buyout_settlement', l.customer_id, p_lot, 'issued')
      returning id into v_id;

      insert into public.invoice_items (invoice_id, sort_order, description, quantity, unit, unit_price)
      select v_id, row_number() over (order by lo.created_at), m.name, lo.weight_kg, 'kg', lo.buy_price_per_kg
      from public.lot_outputs lo
      join public.minerals m on m.id = lo.mineral_id
      where lo.lot_id = p_lot and lo.voided_at is null and not m.is_waste
        and lo.destination = 'company_stock';

      if l.separation_fee > 0 then
        insert into public.invoice_items (invoice_id, sort_order, description, quantity, unit, unit_price)
        values (v_id, 999, 'Less: ' || lower(left(v_fee_line, 1)) || substr(v_fee_line, 2), 1, 'lot', -l.separation_fee);
      end if;
    else
      -- The fee is more than the few minerals bought: the customer owes the difference.
      insert into public.invoices (kind, party_id, lot_id, status)
      values ('separation_fee', l.customer_id, p_lot, 'issued')
      returning id into v_id;

      insert into public.invoice_items (invoice_id, sort_order, description, quantity, unit, unit_price)
      values (v_id, 1, v_fee_line, 1, 'lot', l.separation_fee);

      insert into public.invoice_items (invoice_id, sort_order, description, quantity, unit, unit_price)
      select v_id, 1 + row_number() over (order by lo.created_at), 'Less: ' || m.name || ' bought by Wendish', lo.weight_kg, 'kg', -lo.buy_price_per_kg
      from public.lot_outputs lo
      join public.minerals m on m.id = lo.mineral_id
      where lo.lot_id = p_lot and lo.voided_at is null and not m.is_waste
        and lo.destination = 'company_stock';
    end if;

  else
    insert into public.invoices (kind, party_id, lot_id, status)
    values ('raw_purchase', l.customer_id, p_lot, 'issued')
    returning id into v_id;

    insert into public.invoice_items (invoice_id, sort_order, description, quantity, unit, unit_price)
    values (v_id, 1, v_mineral || ' (raw, as delivered)', l.net_kg, 'kg', l.raw_price_per_kg);
  end if;

  return v_id;
end;
$$;


-- 5. Investors: "flexible" agreements, where the profit is only known at the end.
--    No rate or share is fixed up front; an estimate can be noted.
alter table public.investments drop constraint if exists investments_share;
alter table public.investments add column if not exists estimated_profit numeric(14,2) check (estimated_profit >= 0);

drop function if exists public.create_investment(uuid, numeric, date, date, text, public.return_type, numeric, public.rate_period, numeric, public.payout_frequency, text, jsonb, jsonb);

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
  p_schedule jsonb,
  p_estimated_profit numeric default null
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
    rate_pct, rate_period, profit_share_pct, payout_frequency, notes, estimated_profit
  )
  values (
    p_investor, p_amount, p_start, p_end, nullif(trim(p_purpose), ''), p_return_type,
    p_rate_pct, p_rate_period, p_profit_share_pct, p_payout_frequency, nullif(trim(p_notes), ''), p_estimated_profit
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

revoke all on function public.create_investment(uuid, numeric, date, date, text, public.return_type, numeric, public.rate_period, numeric, public.payout_frequency, text, jsonb, jsonb, numeric) from public;
grant execute on function public.create_investment(uuid, numeric, date, date, text, public.return_type, numeric, public.rate_period, numeric, public.payout_frequency, text, jsonb, jsonb, numeric) to authenticated;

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
  dv.next_due,
  i.estimated_profit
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

grant select on public.investment_summary, public.lot_settlement_summary to authenticated;

notify pgrst, 'reload schema';
