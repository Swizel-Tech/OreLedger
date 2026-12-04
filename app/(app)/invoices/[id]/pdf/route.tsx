import { renderInvoicePdf } from "@/lib/invoice-pdf";
import { createClient, getSignedInUser } from "@/lib/supabase/server";
import type { InvoiceItem, InvoiceSummary, Payment } from "@/lib/types";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSignedInUser())) return new Response("Sign in first.", { status: 401 });

  const { id } = await params;
  const supabase = await createClient();
  const [invRes, itemsRes, payRes, settingsRes] = await Promise.all([
    supabase.from("invoice_summary").select("*").eq("id", id).maybeSingle(),
    supabase.from("invoice_items").select("*").eq("invoice_id", id).order("sort_order"),
    supabase.from("payments").select("*").eq("invoice_id", id).is("voided_at", null).order("payment_date"),
    supabase.from("settings").select("*").maybeSingle(),
  ]);
  if (!invRes.data) return new Response("Invoice not found.", { status: 404 });

  const inv = invRes.data as InvoiceSummary;
  const pdf = await renderInvoicePdf(inv, (itemsRes.data ?? []) as InvoiceItem[], (payRes.data ?? []) as Payment[], settingsRes.data ?? {});

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${inv.invoice_no}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
