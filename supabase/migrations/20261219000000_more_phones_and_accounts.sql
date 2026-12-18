-- ============================================================================
-- Wendish Global Limited (OreLedger)
-- Staff and contacts can have more than one phone number and more than one
-- bank account. The first phone stays in the existing "phone" column.
--
-- bank_accounts: [{"bank": "GTBank", "account_number": "0123456789", "account_name": "Ibrahim Sani"}]
--
-- Run after 20261218000000_fixed_rate_range.sql. Safe to run twice.
-- ============================================================================

alter table public.staff
  add column if not exists other_phones text[] not null default '{}',
  add column if not exists bank_accounts jsonb not null default '[]'::jsonb;

alter table public.parties
  add column if not exists other_phones text[] not null default '{}',
  add column if not exists bank_accounts jsonb not null default '[]'::jsonb;

notify pgrst, 'reload schema';
