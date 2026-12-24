-- ============================================================================
-- MINERAL PRICES: lets the daily schedule save prices
--
-- Only needed for the automatic daily refresh (Vercel calls /api/cron/prices
-- with the server's secret key). "Get prices now" and "Refresh now" on the
-- Prices page work without it. Safe to run more than once.
-- ============================================================================

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update on public.market_prices to service_role;
    grant select on public.market_price_board to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
