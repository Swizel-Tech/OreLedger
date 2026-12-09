-- Wendish's own goods count as stock from the moment they are weighed in.
--
-- Before: goods Wendish bought itself only entered stock after separation, so a
-- delivery of 60 tonnes of iron ore showed in Goods in but not in Stock.
-- Now:    raw goods that belong to Wendish (its own goods, or a customer's raw ore
--         it bought as delivered) are in stock until separation results are
--         recorded. From then on the separated minerals count instead, so nothing
--         is counted twice.
-- Run once in the Supabase SQL editor, after 20261209000000_goods_costs_partial_buy.sql.
-- Safe to run again.

-- Raw goods Wendish holds that have not been separated yet, one row per delivery.
create or replace view public.stock_raw_on_hand
with (security_invoker = true)
as
select
  l.id as lot_id,
  l.lot_no,
  l.arrival_date,
  l.input_mineral_id as mineral_id,
  l.net_kg as kg
from public.lots l
where l.voided_at is null
  and l.settlement in ('company_own', 'raw_buyout')
  and not exists (
    select 1 from public.lot_outputs lo
    where lo.lot_id = l.id and lo.voided_at is null
  );

create or replace view public.stock_on_hand
with (security_invoker = true)
as
with movements as (
  -- Separated minerals Wendish kept or bought
  select lo.mineral_id, lo.weight_kg as kg
  from public.lot_outputs lo
  join public.lots l on l.id = lo.lot_id
  where lo.destination = 'company_stock'
    and lo.voided_at is null
    and l.voided_at is null

  union all

  -- Raw goods Wendish holds, not yet separated
  select mineral_id, kg from public.stock_raw_on_hand

  union all

  -- Sold
  select si.mineral_id, -si.weight_kg
  from public.sale_items si
  join public.sales s on s.id = si.sale_id
  where s.voided_at is null

  union all

  -- Manual adjustments
  select mineral_id, weight_kg
  from public.stock_adjustments
  where voided_at is null
)
select
  m.id as mineral_id,
  m.name,
  coalesce(sum(mv.kg), 0) as on_hand_kg
from public.minerals m
left join movements mv on mv.mineral_id = m.id
where m.is_waste = false
group by m.id, m.name;

grant select on public.stock_raw_on_hand, public.stock_on_hand to authenticated;

notify pgrst, 'reload schema';

-- What stock looks like now.
select name, round(on_hand_kg / 1000, 3) as tonnes from public.stock_on_hand where on_hand_kg <> 0 order by name;
