-- Deliveries are numbered GDS-2026-0001 ("goods") instead of LOT-2026-0001, to match
-- the "Goods in" name used everywhere else. Only new deliveries are affected.
-- Run once in the Supabase SQL editor, after 20261210000000_own_goods_in_stock.sql.
-- Safe to run again.

create or replace function public.assign_doc_no()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  case tg_table_name
    when 'lots' then
      if new.lot_no is null then
        new.lot_no := public.next_doc_no('GDS');
      end if;

    when 'ore_purchases' then
      if new.purchase_no is null then
        new.purchase_no := public.next_doc_no('PUR');
      end if;

    when 'sales' then
      if new.sale_no is null then
        new.sale_no := public.next_doc_no('SAL');
      end if;

    when 'investments' then
      if new.investment_no is null then
        new.investment_no := public.next_doc_no('INVST');
      end if;

    when 'invoices' then
      if new.invoice_no is null then
        new.invoice_no := public.next_doc_no('INV');
      end if;
  end case;

  return new;
end;
$$;
