-- Wendish's own goods count as stock from the moment they are weighed in.
--
-- Before: goods Wendish bought itself only entered stock after separation, so a
-- delivery of 60 tonnes of iron ore showed in Goods in but not in Stock.
-- Now:    raw goods that belong to Wendish (its own goods, or a customer's raw ore
--         it bought as delivered) are in stock until separation results are
--         recorded. From then on the separated minerals count instead, so nothing
--         is counted twice.
--         A delivery need not all be separated: some can be sold raw. The weight
--         that went into separation is kept on the delivery, and only that much
--         leaves raw stock. The rest stays as raw stock until it is sold.
-- Run once in the Supabase SQL editor, after 20261209000000_goods_costs_partial_buy.sql.
-- Safe to run again.

-- How much of a delivery went into separation. Blank means all of it.
alter table public.lots add column if not exists separation_input_kg numeric(14,3);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'lots_separation_input') then
    alter table public.lots add constraint lots_separation_input
      check (separation_input_kg is null or (separation_input_kg > 0 and separation_input_kg <= gross_kg - tare_kg));
  end if;
end $$;

-- Raw goods Wendish holds that have not gone through separation, one row per delivery.
create or replace view public.stock_raw_on_hand
with (security_invoker = true)
as
select lot_id, lot_no, arrival_date, mineral_id, kg
from (
  select
    l.id as lot_id,
    l.lot_no,
    l.arrival_date,
    l.input_mineral_id as mineral_id,
    (case
      when exists (select 1 from public.lot_outputs lo where lo.lot_id = l.id and lo.voided_at is null)
        then l.net_kg - coalesce(l.separation_input_kg, l.net_kg)
      else l.net_kg
    end)::numeric(14,3) as kg
  from public.lots l
  where l.voided_at is null
    and l.settlement in ('company_own', 'raw_buyout')
) r
where kg > 0;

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


-- The weight check compares what came out with what went into separation.
create or replace view public.lot_weight_check
with (security_invoker = true)
as
select
  l.id as lot_id,
  l.lot_no,
  l.status,
  l.net_kg,
  coalesce(o.minerals_kg, 0) as minerals_kg,
  coalesce(o.waste_kg, 0) as waste_kg,
  coalesce(o.minerals_kg, 0) + coalesce(o.waste_kg, 0) as accounted_kg,
  l.input_kg - coalesce(o.minerals_kg, 0) - coalesce(o.waste_kg, 0) as variance_kg,
  round(100 * (l.input_kg - coalesce(o.minerals_kg, 0) - coalesce(o.waste_kg, 0)) / l.input_kg, 2) as variance_pct,
  round(100 * coalesce(o.minerals_kg, 0) / l.input_kg, 2) as recovery_pct,
  case
    when l.status in ('received', 'processing') then null
    else abs(l.input_kg - coalesce(o.minerals_kg, 0) - coalesce(o.waste_kg, 0)) / l.input_kg * 100
      > (select weight_tolerance_pct from public.settings)
  end as flagged,
  l.input_kg
from (
  select x.*, coalesce(x.separation_input_kg, x.net_kg) as input_kg from public.lots x
) l
left join (
  select
    lo.lot_id,
    sum(lo.weight_kg) filter (where not m.is_waste) as minerals_kg,
    sum(lo.weight_kg) filter (where m.is_waste) as waste_kg
  from public.lot_outputs lo
  join public.minerals m on m.id = lo.mineral_id
  where lo.voided_at is null
  group by lo.lot_id
) o on o.lot_id = l.id
where l.voided_at is null
  and l.settlement is distinct from 'raw_buyout';

grant select on public.stock_raw_on_hand, public.stock_on_hand, public.lot_weight_check to authenticated;

notify pgrst, 'reload schema';

-- What stock looks like now.
select name, round(on_hand_kg / 1000, 3) as tonnes from public.stock_on_hand where on_hand_kg <> 0 order by name;
