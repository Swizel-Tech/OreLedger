import { canUse, getAccess } from "@/lib/access";
import { renderStatementPdf } from "@/lib/statement-pdf";
import { createClient } from "@/lib/supabase/server";
import type { Dividend, InvestmentSummary } from "@/lib/types";
import { todayISO } from "@/lib/utils";

export const runtime = "nodejs";

/** The investor's statement for one investment, as a PDF. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await getAccess();
  if (!access) return new Response("Sign in first.", { status: 401 });
  if (!canUse(access, "investors")) return new Response("You do not have access to investors.", { status: 403 });

  const { id } = await params;
  const supabase = await createClient();
  const [invRes, divRes, payRes, settingsRes] = await Promise.all([
    supabase.from("investment_summary").select("*").eq("id", id).maybeSingle(),
    supabase.from("dividends").select("*").eq("investment_id", id).neq("status", "void").order("due_date"),
    supabase.from("payments").select("payment_date, amount, direction, dividend_id, receipt_no").eq("investment_id", id).is("voided_at", null).order("payment_date").order("created_at"),
    supabase.from("settings").select("*").maybeSingle(),
  ]);
  if (!invRes.data) return new Response("Investment not found.", { status: 404 });
  const inv = invRes.data as InvestmentSummary;

  type Pay = { payment_date: string; amount: number; direction: "in" | "out"; dividend_id: string | null; receipt_no: string | null };
  const pays = (payRes.data ?? []) as Pay[];
  const paidByDividend: Record<string, number> = {};
  for (const p of pays) if (p.dividend_id) paidByDividend[p.dividend_id] = (paidByDividend[p.dividend_id] ?? 0) + Number(p.amount);

  const pdf = await renderStatementPdf(
    inv,
    (divRes.data ?? []) as Dividend[],
    paidByDividend,
    pays.map((p) => ({
      date: p.payment_date,
      what: p.direction === "in" ? "Paid in by the investor" : p.dividend_id ? "Payout" : "Principal handed back",
      amount: Number(p.amount),
      direction: p.direction,
      receipt_no: p.receipt_no,
    })),
    settingsRes.data ?? {},
    todayISO(),
  );

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="Statement-${inv.investment_no}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
