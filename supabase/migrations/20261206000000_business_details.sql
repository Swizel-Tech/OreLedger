-- ============================================================================
-- Wendish Global Limited: company details from the official letterhead.
-- They print on invoices, receipts and payment vouchers.
-- Only fills blanks: anything already typed in Settings is left as it is.
-- ============================================================================

update public.settings
set
  rc_number = coalesce(nullif(trim(rc_number), ''), '1483338'),
  address   = coalesce(nullif(trim(address), ''), 'No. 12, Konoko Crescent, Wuse II, Abuja, Nigeria'),
  phone     = coalesce(nullif(trim(phone), ''), '0706 919 9153'),
  email     = coalesce(nullif(trim(email), ''), 'wendishglobalcompany@gmail.com');
