-- ============================================================================
-- Wendish Global Limited (OreLedger)
-- Daily labour paid by the tonne: separation workers are paid a rate per tonne,
-- and the rate changes, so each entry keeps the tonnes and the rate it was paid at.
--
-- Run after 20261214000000_payback.sql. Safe to run twice.
-- ============================================================================

alter table public.labour_entries
  add column if not exists tonnes numeric(14,3) check (tonnes is null or tonnes > 0),
  add column if not exists rate_per_tonne numeric(14,2) check (rate_per_tonne is null or rate_per_tonne > 0);

notify pgrst, 'reload schema';
