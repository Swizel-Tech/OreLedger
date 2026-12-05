-- ============================================================================
-- Wendish Global Limited (OreLedger)
-- 1. Invoices to anyone: a staff member or someone who is not a contact.
-- 2. Invoices that pay money OUT (for example cash given to staff to buy something).
-- 3. Daily register: who paid the labourer.
--
-- Run after 20261205000000_receipts_payroll_access.sql. Safe to run twice.
-- ============================================================================

-- Two more kinds of contact, so an invoice can be made out to them.
alter type public.party_role add value if not exists 'staff';
alter type public.party_role add value if not exists 'other';

-- false = they pay Wendish (a normal invoice).  true = Wendish pays them.
alter table public.invoices add column if not exists pays_out boolean not null default false;

create or replace view public.invoice_summary
with (security_invoker = true)
as
select
  i.id,
  i.invoice_no,
  i.kind,
  i.party_id,
  p.name as party_name,
  i.lot_id,
  l.lot_no,
  i.sale_id,
  i.issue_date,
  i.due_date,
  i.status,
  i.notes,
  i.voided_at,
  i.void_reason,
  i.created_at,
  (case when i.kind in ('buyout_settlement', 'raw_purchase') or i.pays_out then 'out' else 'in' end)::public.payment_direction as direction,
  coalesce(it.total, 0) as total,
  coalesce(pay.paid, 0) as paid,
  coalesce(it.total, 0) - coalesce(pay.paid, 0) as balance
from public.invoices i
join public.parties p on p.id = i.party_id
left join public.lots l on l.id = i.lot_id
left join (
  select invoice_id, sum(amount) as total
  from public.invoice_items
  group by invoice_id
) it on it.invoice_id = i.id
left join (
  select invoice_id, sum(amount) as paid
  from public.payments
  where voided_at is null
  group by invoice_id
) pay on pay.invoice_id = i.id;

-- A free-form invoice. p_items: [{"description": "...", "quantity": 1, "unit": "trip", "unit_price": 50000}]
drop function if exists public.create_custom_invoice(uuid, date, date, text, jsonb);

create or replace function public.create_custom_invoice(p_party uuid, p_issue date, p_due date, p_notes text, p_items jsonb, p_pays_out boolean default false)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_invoice uuid;
begin
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one line to the invoice.';
  end if;

  insert into public.invoices (kind, party_id, issue_date, due_date, status, notes, pays_out)
  values ('custom', p_party, coalesce(p_issue, current_date), p_due, 'issued', p_notes, coalesce(p_pays_out, false))
  returning id into v_invoice;

  insert into public.invoice_items (invoice_id, sort_order, description, quantity, unit, unit_price)
  select v_invoice, row_number() over (), x.description, x.quantity, nullif(x.unit, ''), x.unit_price
  from jsonb_to_recordset(p_items) as x(description text, quantity numeric, unit text, unit_price numeric);

  return v_invoice;
end;
$$;

revoke all on function public.create_custom_invoice(uuid, date, date, text, jsonb, boolean) from public;
grant execute on function public.create_custom_invoice(uuid, date, date, text, jsonb, boolean) to authenticated;
grant select on public.invoice_summary to authenticated;

-- Daily register: the person who handed over the money.
alter table public.labour_entries add column if not exists paid_by text;

notify pgrst, 'reload schema';
