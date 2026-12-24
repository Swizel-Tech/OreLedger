-- ============================================================================
-- MINERAL PRICES
--   1. World prices fetched from outside sources (IMF monthly, a daily service)
--   2. Local buying and selling prices, per tonne, with their history
--   3. The dollar rate used to show world prices in naira
-- Safe to run more than once.
-- ============================================================================

-- 1. WORLD PRICES ------------------------------------------------------------
-- One row per mineral, per source, per period. `period` is the first day of the
-- month for monthly averages and the day itself for daily quotes.

create table if not exists public.market_prices (
  id uuid primary key default gen_random_uuid(),
  commodity text not null,
  source text not null check (source in ('imf', 'daily')),
  period date not null,
  price numeric(18,4) not null check (price >= 0),
  currency text not null default 'USD',
  unit text,
  -- Change reported by the source itself (daily quotes). Monthly change is worked out from the row before.
  change_pct numeric(10,4),
  fetched_at timestamptz not null default now(),
  unique (commodity, source, period)
);

create index if not exists market_prices_recent on public.market_prices (source, period desc);

alter table public.market_prices enable row level security;

-- Everyone signed in can see prices. Only the owner and admins can bring in new ones.
drop policy if exists market_prices_read on public.market_prices;
create policy market_prices_read on public.market_prices
  for select to authenticated using (public.is_app_user());

drop policy if exists market_prices_insert on public.market_prices;
create policy market_prices_insert on public.market_prices
  for insert to authenticated with check (public.is_manager());

drop policy if exists market_prices_update on public.market_prices;
create policy market_prices_update on public.market_prices
  for update to authenticated using (public.is_manager()) with check (public.is_manager());

grant select, insert, update on public.market_prices to authenticated;

-- The latest price of each mineral from each source, with the one before it.
create or replace view public.market_price_board
with (security_invoker = true)
as
select commodity, source, period, price, currency, unit, change_pct, fetched_at, prev_price, prev_period
from (
  select
    m.*,
    lag(m.price) over w as prev_price,
    lag(m.period) over w as prev_period,
    row_number() over (partition by m.commodity, m.source order by m.period desc) as rn
  from public.market_prices m
  window w as (partition by m.commodity, m.source order by m.period)
) ranked
where rn = 1;

grant select on public.market_price_board to authenticated;


-- 2. LOCAL PRICES ------------------------------------------------------------
-- mineral_prices has been in the database from the start but was never used.
-- Prices are entered per tonne, like everywhere else in the app.

alter table public.mineral_prices add column if not exists price_per_tonne numeric(16,2)
  check (price_per_tonne is null or price_per_tonne >= 0);

create index if not exists mineral_prices_latest on public.mineral_prices (mineral_id, side, effective_from desc, created_at desc);


-- 3. DOLLAR RATE -------------------------------------------------------------

alter table public.settings add column if not exists usd_ngn_rate numeric(12,2)
  check (usd_ngn_rate is null or usd_ngn_rate > 0);

notify pgrst, 'reload schema';
