-- First real delivery: 60 tonnes of iron ore, Wendish stock, at 38,000 a tonne,
-- with its four costs. Run ONCE in the Supabase SQL editor, after the
-- 20261209000000_goods_costs_partial_buy.sql update.
-- The arrival date and time are set to now; change them on the delivery's page if needed.

with owner as (
  select user_id from public.app_users where role = 'owner' order by created_at limit 1
),
delivery as (
  insert into public.lots
    (arrival_date, arrival_time, source, settlement, input_mineral_id,
     gross_kg, tare_kg, goods_price_per_tonne, notes, created_by)
  select
    (now() at time zone 'Africa/Lagos')::date,
    (now() at time zone 'Africa/Lagos')::time(0),
    'own_purchase', 'company_own', m.id,
    60000, 0, 38000,
    'Iron ore, 60 tonnes at 38,000 a tonne = 2,280,000',
    (select user_id from owner)
  from public.minerals m
  where m.name = 'Iron ore'
  returning id, lot_no, arrival_date
),
costs as (
  insert into public.expenses
    (expense_date, category, description, amount, lot_id, created_by)
  select d.arrival_date, c.category, 'Cost on goods received', c.amount, d.id,
         (select user_id from owner)
  from delivery d
  cross join (values
    ('Revenue / King / Civil Defence', 200000),
    ('Transport', 700000),
    ('Loading', 90000),
    ('Road', 40000)
  ) as c(category, amount)
  returning amount
)
select
  (select lot_no from delivery) as delivery_no,
  60 as tonnes,
  60 * 38000 as goods,
  (select sum(amount) from costs) as costs,
  60 * 38000 + (select sum(amount) from costs) as total;
