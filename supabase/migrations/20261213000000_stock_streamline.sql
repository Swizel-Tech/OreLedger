-- Streamlined stock: Wendish stock and customer stock, each with its history.
--
--   * Goods in is for customers' trucks. Ore purchases is for what Wendish buys.
--     Both are still stored as deliveries; this update adds what the new screens need.
--   * stock_movements: every time Wendish stock goes up or down, with why
--     (bought, went into separation, came out of separation, bought from a
--     customer, sold, adjusted). Wendish stock on hand is the sum of these.
--   * customer_stock: what customers have in the shed, raw or separated, until
--     they collect it. Buying from a customer moves it into Wendish stock.
--   * A delivery can be marked as collected by the customer.
--   * Earlier ore purchases that were never weighed in become deliveries, so they
--     show in Wendish stock.
-- Run once in the Supabase SQL editor, after 20261212000000_recovery_codes.sql.
-- Safe to run again.

alter table public.lots add column if not exists supplier_id uuid references public.parties(id);
alter table public.lots add column if not exists collected_at timestamptz;
alter table public.lots add column if not exists collected_note text;

-- Earlier ore purchases with no delivery: weigh them in as recorded.
insert into public.lots (arrival_date, source, settlement, input_mineral_id, gross_kg, tare_kg, purchase_id, supplier_id, notes, created_by)
select op.purchase_date, 'own_purchase', 'company_own', op.mineral_id, op.quantity_kg, 0, op.id, op.supplier_id,
       'Brought across from purchase ' || coalesce(op.purchase_no, ''), op.created_by
from public.ore_purchases op
where op.voided_at is null
  and not exists (select 1 from public.lots l where l.purchase_id = op.id and l.voided_at is null);

-- Deliveries already tied to a purchase take its supplier.
update public.lots l
set supplier_id = op.supplier_id
from public.ore_purchases op
where l.purchase_id = op.id and l.supplier_id is null and op.supplier_id is not null;

-- ---------------------------------------------------------------------------
-- Every movement of Wendish stock. Plus = into stock, minus = out of stock.
-- ---------------------------------------------------------------------------
create or replace view public.stock_movements
with (security_invoker = true)
as
select
  mv.moved_on,
  mv.moved_at,
  mv.mineral_id,
  m.name as mineral_name,
  mv.kg,
  mv.kind,
  mv.lot_id,
  mv.lot_no,
  mv.own_goods,
  mv.sale_id,
  mv.sale_no,
  mv.party_name,
  mv.note
from (
  -- Ore Wendish bought for itself
  select l.arrival_date as moved_on, l.created_at as moved_at, l.input_mineral_id as mineral_id,
         l.net_kg::numeric as kg, 'bought'::text as kind, l.id as lot_id, l.lot_no, true as own_goods,
         null::uuid as sale_id, null::text as sale_no, sp.name as party_name, null::text as note
  from public.lots l
  left join public.parties sp on sp.id = l.supplier_id
  where l.voided_at is null and l.settlement = 'company_own'

  union all

  -- Raw ore bought from a customer as delivered
  select l.arrival_date, l.created_at, l.input_mineral_id,
         l.net_kg::numeric, 'bought_raw_from_customer', l.id, l.lot_no, false,
         null, null, c.name, null
  from public.lots l
  left join public.parties c on c.id = l.customer_id
  where l.voided_at is null and l.settlement = 'raw_buyout'

  union all

  -- Raw ore that went into separation
  select coalesce(l.separated_on, (fo.first_at at time zone 'Africa/Lagos')::date), coalesce(l.separated_at, fo.first_at), l.input_mineral_id,
         -coalesce(l.separation_input_kg, l.net_kg)::numeric, 'into_separation', l.id, l.lot_no, l.settlement = 'company_own',
         null, null, null, null
  from public.lots l
  join lateral (
    select min(lo.created_at) as first_at
    from public.lot_outputs lo
    where lo.lot_id = l.id and lo.voided_at is null
  ) fo on fo.first_at is not null
  where l.voided_at is null and l.settlement in ('company_own', 'raw_buyout')

  union all

  -- Separated minerals that went into Wendish stock: from its own ore, or bought from a customer
  select coalesce(l.separated_on, (lo.created_at at time zone 'Africa/Lagos')::date), lo.created_at, lo.mineral_id,
         lo.weight_kg::numeric,
         case when l.settlement in ('company_own', 'raw_buyout') then 'from_separation' else 'bought_from_customer' end,
         l.id, l.lot_no, l.settlement = 'company_own',
         null, null,
         case when l.settlement in ('company_own', 'raw_buyout') then null else c.name end,
         null
  from public.lot_outputs lo
  join public.lots l on l.id = lo.lot_id
  left join public.parties c on c.id = l.customer_id
  where lo.destination = 'company_stock' and lo.voided_at is null and l.voided_at is null

  union all

  -- Sold
  select s.sale_date, si.created_at, si.mineral_id,
         -si.weight_kg::numeric, 'sold', null, null, null,
         s.id, s.sale_no, b.name, null
  from public.sale_items si
  join public.sales s on s.id = si.sale_id
  left join public.parties b on b.id = s.buyer_id
  where s.voided_at is null

  union all

  -- Manual adjustments
  select a.adj_date, a.created_at, a.mineral_id,
         a.weight_kg::numeric, 'adjusted', null, null, null,
         null, null, null, a.reason
  from public.stock_adjustments a
  where a.voided_at is null
) mv
join public.minerals m on m.id = mv.mineral_id
where m.is_waste = false;

-- Wendish stock on hand is the sum of its movements.
create or replace view public.stock_on_hand
with (security_invoker = true)
as
select
  m.id as mineral_id,
  m.name,
  coalesce(sum(mv.kg), 0) as on_hand_kg
from public.minerals m
left join public.stock_movements mv on mv.mineral_id = m.id
where m.is_waste = false
group by m.id, m.name;

-- ---------------------------------------------------------------------------
-- What customers have in the shed until they collect it.
-- ---------------------------------------------------------------------------
create or replace view public.customer_stock
with (security_invoker = true)
as
-- Raw, waiting for separation
select l.id as lot_id, l.lot_no, l.customer_id, c.name as customer_name, 'raw'::text as state,
       l.input_mineral_id as mineral_id, m.name as mineral_name, l.net_kg::numeric as kg, l.arrival_date as since
from public.lots l
left join public.parties c on c.id = l.customer_id
join public.minerals m on m.id = l.input_mineral_id
where l.voided_at is null
  and l.source = 'customer'
  and l.settlement is distinct from 'raw_buyout'
  and l.collected_at is null
  and not exists (select 1 from public.lot_outputs lo where lo.lot_id = l.id and lo.voided_at is null)

union all

-- Separated, waiting to be collected
select l.id, l.lot_no, l.customer_id, c.name, 'separated',
       lo.mineral_id, m.name, lo.weight_kg::numeric, coalesce(l.separated_on, (lo.created_at at time zone 'Africa/Lagos')::date)
from public.lot_outputs lo
join public.lots l on l.id = lo.lot_id
left join public.parties c on c.id = l.customer_id
join public.minerals m on m.id = lo.mineral_id
where lo.voided_at is null
  and lo.destination = 'returned_to_customer'
  and m.is_waste = false
  and l.voided_at is null
  and l.source = 'customer'
  and l.collected_at is null;

grant select on public.stock_movements, public.stock_on_hand, public.customer_stock to authenticated;

notify pgrst, 'reload schema';

-- What stock looks like now.
select 'Wendish stock' as whose, name as mineral, round(on_hand_kg / 1000, 3) as tonnes
from public.stock_on_hand where on_hand_kg <> 0
union all
select 'Customer stock: ' || coalesce(customer_name, '?'), mineral_name, round(sum(kg) / 1000, 3)
from public.customer_stock group by customer_name, mineral_name
order by 1, 2;
