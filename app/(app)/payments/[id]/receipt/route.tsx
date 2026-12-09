import { canUse, getAccess } from "@/lib/access";
import { renderReceiptPdf, type ReceiptData } from "@/lib/receipt-pdf";
import { createClient } from "@/lib/supabase/server";
import { invoiceTitle, type InvoiceSummary, type PurchaseSummary } from "@/lib/types";

export const runtime = "nodejs";

/** The receipt (money in) or payment voucher (money out) for one payment, as a PDF. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await getAccess();
  if (!access) return new Response("Sign in first.", { status: 401 });
  if (!canUse(access, "invoices") && !canUse(access, "purchases") && !canUse(access, "investors")) return new Response("You do not have access to receipts.", { status: 403 });

  const { id } = await params;
  const supabase = await createClient();
  const { data: pay } = await supabase.from("payments").select("*, party:parties(name)").eq("id", id).maybeSingle();
  if (!pay) return new Response("Payment not found.", { status: 404 });

  const [invRes, purRes, settingsRes] = await Promise.all([
    pay.invoice_id ? supabase.from("invoice_summary").select("*").eq("id", pay.invoice_id).maybeSingle() : null,
    pay.purchase_id ? supabase.from("purchase_summary").select("*").eq("id", pay.purchase_id).maybeSingle() : null,
    supabase.from("settings").select("*").maybeSingle(),
  ]);
  const inv = (invRes?.data ?? null) as InvoiceSummary | null;
  const pur = (purRes?.data ?? null) as PurchaseSummary | null;

  let purpose = pay.notes || "Payment";
  let doc: ReceiptData["doc"];
  if (inv) {
    purpose = `${invoiceTitle(inv)} ${inv.invoice_no}${inv.lot_no ? ` (ref ${inv.lot_no})` : ""}`;
    doc = { label: invoiceTitle(inv), total: Number(inv.total), paid: Number(inv.paid), balance: Number(inv.balance) };
  } else if (pay.investment_id) {
    const { data: investment } = await supabase.from("investments").select("investment_no").eq("id", pay.investment_id).maybeSingle();
    const no = investment?.investment_no ?? "investment";
    if (pay.dividend_id) {
      const { data: d } = await supabase.from("dividends").select("period_start, period_end").eq("id", pay.dividend_id).maybeSingle();
      purpose = `Payout on ${no}${d ? `, for ${d.period_start} to ${d.period_end}` : ""}`;
    } else {
      purpose = `Principal handed back on ${no}`;
    }
  } else if (pur) {
    purpose = `Ore purchase ${pur.purchase_no}, ${pur.mineral_name}${pur.site_location ? ` from ${pur.site_location}` : ""}`;
    doc = { label: "Purchase", total: Number(pur.total_cost), paid: Number(pur.paid), balance: Number(pur.balance) };
  }

  const receiptNo: string = pay.receipt_no ?? `RCT-${String(pay.id).slice(0, 8).toUpperCase()}`;
  const pdf = await renderReceiptPdf(
    {
      receipt_no: receiptNo,
      direction: pay.direction,
      amount: Number(pay.amount),
      payment_date: pay.payment_date,
      recorded_at: pay.created_at ?? null,
      method: pay.method,
      reference: pay.reference,
      notes: inv || pur ? pay.notes : null,
      voided: Boolean(pay.voided_at),
      party_name: (pay.party as { name: string } | null)?.name ?? inv?.party_name ?? pur?.supplier_name ?? "Not recorded",
      purpose,
      doc,
    },
    settingsRes.data ?? {},
  );

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${receiptNo}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
