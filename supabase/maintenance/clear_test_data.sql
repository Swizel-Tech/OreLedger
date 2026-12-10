-- ============================================================================
-- Wendish Global Limited (OreLedger)
-- CLEAR ALL TEST RECORDS, ready for real data.
--
-- THIS CANNOT BE UNDONE. Supabase's free plan keeps no backups.
--
-- It DELETES every: delivery (lot) and what was separated from it, ore purchase,
-- sale, stock adjustment, invoice, payment and receipt, expense, investment and
-- payout, salary payment, daily labour entry, and the activity history.
-- Document numbers start again from 0001.
--
-- It KEEPS: the people who can sign in and their access, Settings (business
-- details, rates, alerts), and the list of minerals.
--
-- Contacts and permanent staff: kept by default. To clear them too, remove the
-- two dashes in front of the lines marked OPTIONAL below before running.
--
-- This file is NOT one of the numbered update files. Run it once, on purpose.
-- ============================================================================

begin;

truncate table
  public.payments,
  public.invoice_items,
  public.invoices,
  public.dividends,
  public.investment_lots,
  public.investments,
  public.sale_items,
  public.sales,
  public.stock_adjustments,
  public.lot_outputs,
  public.expenses,
  public.lots,
  public.ore_purchases,
  public.salary_payments,
  public.labour_entries,
  public.attachments,
  public.audit_log
restart identity cascade;

-- OPTIONAL: also clear customers, suppliers, buyers, investors and other contacts.
-- truncate table public.parties restart identity cascade;

-- OPTIONAL: also clear the permanent staff list.
-- truncate table public.staff restart identity cascade;

-- Numbering starts again: GDS-, INV-, RCT-, PUR-, SAL-, INVST- all from 0001.
delete from public.doc_counters;

commit;

-- Check: every number below should be 0.
select
  (select count(*) from public.lots) as deliveries,
  (select count(*) from public.invoices) as invoices,
  (select count(*) from public.payments) as payments,
  (select count(*) from public.expenses) as expenses,
  (select count(*) from public.investments) as investments,
  (select count(*) from public.labour_entries) as labour_entries;
