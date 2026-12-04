-- ============================================================================
-- Data API grants
--
-- New Supabase projects no longer expose public tables to the Data API
-- automatically: each table needs an explicit GRANT before the app
-- (supabase-js) can reach it. Row-level security still decides which rows
-- a signed-in user sees; these grants only let the request through the door.
--
-- Only the signed-in role (authenticated) gets access. Nothing is granted to
-- anon, and nobody gets DELETE.
-- ============================================================================

grant usage on schema public to authenticated;

-- Business tables: read, add, edit (no delete — records are voided instead).
grant select, insert, update on
  public.parties,
  public.minerals,
  public.mineral_prices,
  public.ore_purchases,
  public.lots,
  public.lot_outputs,
  public.stock_adjustments,
  public.sales,
  public.sale_items,
  public.investments,
  public.investment_lots,
  public.dividends,
  public.invoices,
  public.invoice_items,
  public.payments,
  public.expenses,
  public.attachments
to authenticated;

-- Settings: single row, read and edit only.
grant select, update on public.settings to authenticated;

-- Read-only: own access record, the audit trail, and the summary views.
grant select on
  public.app_users,
  public.audit_log,
  public.lot_weight_check,
  public.stock_on_hand,
  public.lot_settlement_summary,
  public.invoice_balances
to authenticated;

-- doc_counters gets no grant on purpose: only the numbering function touches it.

-- Tell the Data API to pick up the change straight away.
notify pgrst, 'reload schema';
