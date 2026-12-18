-- ============================================================================
-- Wendish Global Limited (OreLedger)
-- The fixed investment plan is a range (30% to 40% a year), agreed per investor.
-- settings.invest_fixed_rate_pa is the highest rate; this adds the lowest.
--
-- Run after 20261217000000_sale_other_materials.sql. Safe to run twice.
-- ============================================================================

alter table public.settings
  add column if not exists invest_fixed_rate_min numeric(7,3) not null default 30 check (invest_fixed_rate_min >= 0);

notify pgrst, 'reload schema';
