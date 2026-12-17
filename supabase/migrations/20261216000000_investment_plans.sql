-- ============================================================================
-- Wendish Global Limited (OreLedger)
-- Investment plans: Fixed rate (a yearly rate, split by the months invested),
-- Profit sharing (share announced when profit is declared) and Flexible
-- (rate set by the ED, it can change). The rates live in Settings.
--
-- Run after 20261215000000_wages_per_tonne.sql. Safe to run twice.
-- ============================================================================

alter table public.investments
  add column if not exists plan text check (plan is null or plan in ('fixed', 'profit_share', 'flexible')),
  add column if not exists term_months integer check (term_months is null or term_months between 1 and 120),
  add column if not exists wht_pct numeric(5,2) check (wht_pct is null or wht_pct between 0 and 100);

alter table public.settings
  add column if not exists invest_fixed_rate_pa numeric(7,3) not null default 40 check (invest_fixed_rate_pa >= 0),
  add column if not exists invest_flexible_rate_pa numeric(7,3) check (invest_flexible_rate_pa is null or invest_flexible_rate_pa >= 0),
  add column if not exists invest_wht_pct numeric(5,2) not null default 10 check (invest_wht_pct between 0 and 100);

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
  i.estimated_profit,
  i.plan,
  i.term_months,
  i.wht_pct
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

notify pgrst, 'reload schema';
