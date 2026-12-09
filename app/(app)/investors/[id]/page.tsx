import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText } from "lucide-react";
import { DownloadButton } from "@/components/download-button";
import { PaymentForm, VoidWithReason } from "@/components/money-forms";
import { PageHeader } from "@/components/page-header";
import { ReceiptLink } from "@/components/receipt-link";
import { Badge, Button, Card, EmptyState, buttonClass } from "@/components/ui";
import { investmentState } from "@/lib/investments";
import { createClient } from "@/lib/supabase/server";
import { methodLabels, returnTerms, type Dividend, type InvestmentSummary, type Payment } from "@/lib/types";
import { cn, formatDate, formatMoney, todayISO } from "@/lib/utils";
import { payInvestor, receiveInvestment, voidInvestment, voidInvestorPayment, voidPayout } from "../actions";
import { PayoutForm } from "./parts";

export const metadata: Metadata = { title: "Investment" };

export default async function InvestmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [invRes, divRes, payRes, lotRes] = await Promise.all([
    supabase.from("investment_summary").select("*").eq("id", id).maybeSingle(),
    supabase.from("dividends").select("*").eq("investment_id", id).order("due_date"),
    supabase.from("payments").select("*").eq("investment_id", id).is("voided_at", null).order("payment_date", { ascending: false }).order("created_at", { ascending: false }),
    supabase.from("investment_lots").select("lot:lots(id, lot_no, status)").eq("investment_id", id),
  ]);
  if (!invRes.data) notFound();
  const inv = invRes.data as InvestmentSummary;
  const dividends = ((divRes.data ?? []) as Dividend[]).filter((d) => d.status !== "void");
  const payments = (payRes.data ?? []) as (Payment & { dividend_id: string | null })[];
  const lots = ((lotRes.data ?? []) as unknown as { lot: { id: string; lot_no: string; status: string } | null }[]).flatMap((l) => (l.lot ? [l.lot] : []));

  const today = todayISO();
  const state = investmentState(inv, today);
  const isVoid = Boolean(inv.voided_at);
  const paidIn = Number(inv.paid_in);
  const held = Math.round((paidIn - Number(inv.principal_back)) * 100) / 100;
  const toCome = Math.round((Number(inv.amount) - paidIn) * 100) / 100;
  const flexible = inv.return_type === "profit_share" && inv.profit_share_pct == null;
  const paidOn = (dividendId: string) => payments.filter((p) => p.dividend_id === dividendId).reduce((sum, p) => sum + Number(p.amount), 0);
  const nextUnpaid = dividends.find((d) => d.status === "due");
  const nextLeft = nextUnpaid ? Math.round((Number(nextUnpaid.amount_due) - paidOn(nextUnpaid.id)) * 100) / 100 : 0;

  return (
    <>
      <PageHeader
        back={{ href: "/investors", label: "Investors" }}
        title={inv.investor_name}
        description={`${inv.investment_no}. ${returnTerms(inv)}`}
        actions={
          <DownloadButton href={`/investors/${inv.id}/statement`} filename={`Statement-${inv.investment_no}.pdf`} className={buttonClass("secondary")}>
            Download statement
          </DownloadButton>
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Badge tone={state.tone}>{state.label}</Badge>
        {inv.invoice_id && (
          <Link href={`/invoices/${inv.invoice_id}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:underline">
            <FileText className="size-4" aria-hidden="true" /> Investment invoice {inv.invoice_no}
          </Link>
        )}
        {paidIn <= 0.004 && !isVoid && inv.invoice_id && <span className="text-sm text-warn">The investor has not paid in yet. Record the money on this page to give them a receipt.</span>}
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Amount agreed", formatMoney(Number(inv.amount)), `From ${formatDate(inv.start_date)}${inv.end_date ? ` to ${formatDate(inv.end_date)}` : ", open-ended"}`],
          ["Paid in by the investor", formatMoney(paidIn), paidIn + 0.004 >= Number(inv.amount) ? "In full" : `${formatMoney(Number(inv.amount) - paidIn)} still to come`],
          ["Payouts paid", formatMoney(Number(inv.payouts_paid)), Number(inv.payouts_total) > 0 ? `of ${formatMoney(Number(inv.payouts_total))} listed` : "No payouts listed yet"],
          ["Money still held", formatMoney(held), Number(inv.principal_back) > 0 ? `${formatMoney(Number(inv.principal_back))} handed back` : "Principal not yet handed back"],
        ].map(([label, value, hint]) => (
          <div key={label} className="glass rounded-2xl p-4">
            <p className="text-xs text-muted">{label}</p>
            <p className="font-display tabular mt-1 text-2xl font-semibold">{value}</p>
            <p className="mt-0.5 text-xs text-muted">{hint}</p>
          </div>
        ))}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-6">
          <Card title="Payouts" description={flexible ? `Flexible: record the actual profit here when it is known.${inv.estimated_profit != null ? ` Estimated at the start: ${formatMoney(Number(inv.estimated_profit))}.` : ""}` : inv.return_type === "profit_share" ? "Profit share: add each payout when the profit is known." : "Worked out from the rate and the dates."}>
            {dividends.length === 0 ? (
              <EmptyState title="No payouts listed yet">Add the first one with the form under this list.</EmptyState>
            ) : (
              <ul className="divide-y divide-line">
                {dividends.map((d) => {
                  const paid = paidOn(d.id);
                  const overdue = d.status === "due" && d.due_date <= today;
                  return (
                    <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
                          <span className="tabular">{formatMoney(Number(d.amount_due))}</span>
                          <Badge tone={d.status === "paid" ? "ok" : overdue ? "danger" : paid > 0 ? "warn" : "neutral"}>
                            {d.status === "paid" ? "Paid" : overdue ? "Due now" : paid > 0 ? "Part paid" : "Coming up"}
                          </Badge>
                        </p>
                        <p className="text-xs text-muted">
                          Due {formatDate(d.due_date)}, for {formatDate(d.period_start)} to {formatDate(d.period_end)}
                          {paid > 0 && d.status !== "paid" ? `. ${formatMoney(paid)} paid so far` : ""}
                          {d.notes ? `. ${d.notes}` : ""}
                        </p>
                      </div>
                      {d.status === "due" && paid === 0 && !isVoid && (
                        <form action={voidPayout.bind(null, inv.id, d.id)}>
                          <Button type="submit" variant="danger" small title="Cancel this payout">
                            Cancel
                          </Button>
                        </form>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {!isVoid && (
              <details className="border-t border-line">
                <summary className="cursor-pointer px-5 py-3 text-sm font-medium text-brand">{flexible ? "Record the actual profit" : "Add a payout by hand"}</summary>
                <PayoutForm investmentId={inv.id} today={today} />
              </details>
            )}
          </Card>

          <Card title="Money paid to and from the investor">
            {payments.length === 0 ? (
              <EmptyState title="No payments yet" />
            ) : (
              <ul className="divide-y divide-line">
                {payments.map((p) => {
                  const what = p.direction === "in" ? "Paid in by the investor" : p.dividend_id ? "Payout" : "Principal handed back";
                  return (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                      <div className="min-w-0">
                        <p className={cn("tabular text-[15px] font-semibold", p.direction === "in" ? "text-ok" : "")}>
                          {p.direction === "in" ? "+" : "-"}
                          {formatMoney(Number(p.amount))}
                        </p>
                        <p className="truncate text-xs text-muted">
                          {what}, {formatDate(p.payment_date)}, {methodLabels[p.method ?? "other"] ?? "Other"}
                          {p.reference ? `, ref ${p.reference}` : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <ReceiptLink paymentId={p.id} receiptNo={p.receipt_no} voucher={p.direction === "out"} />
                        {p.direction === "out" && !isVoid && (
                          <form action={voidInvestorPayment.bind(null, inv.id, p.id)}>
                            <Button type="submit" variant="danger" small title="Remove this payment (kept in the audit log)">
                              Remove
                            </Button>
                          </form>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card title="Goods this money is for">
            {lots.length === 0 ? (
              <EmptyState title="Not tied to a delivery" />
            ) : (
              <ul className="flex flex-wrap gap-2 p-5">
                {lots.map((l) => (
                  <li key={l.id}>
                    <Link href={`/lots/${l.id}`} className="glass inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-medium hover:border-brand/40">
                      {l.lot_no}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {(inv.purpose || inv.notes) && (
              <p className="border-t border-line px-5 py-3 text-sm text-muted">
                {inv.purpose}
                {inv.purpose && inv.notes ? ". " : ""}
                {inv.notes}
              </p>
            )}
          </Card>

          {!isVoid && paidIn <= 0.004 && Number(inv.payouts_paid) <= 0.004 && (
            <details>
              <summary className="cursor-pointer text-sm font-medium text-danger">Void this investment</summary>
              <div className="mt-3 max-w-md">
                <VoidWithReason action={voidInvestment.bind(null, inv.id)} label="Void investment" placeholder="Why is it being voided?" />
              </div>
            </details>
          )}
        </div>

        {!isVoid && (
          <div className="flex flex-col gap-6">
            {inv.invoice_id && toCome > 0.004 && (
              <Card title="Receive the investment" description={`${formatMoney(toCome)} still to come in. Saving this creates the receipt for the investor to sign.`}>
                <PaymentForm key={`in-${toCome}`} action={receiveInvestment.bind(null, inv.id, inv.invoice_id)} balance={toCome} today={today} submitLabel="Record money received" />
              </Card>
            )}
            {nextUnpaid && nextLeft > 0 && (
              <Card title="Pay the next payout" description={`${formatMoney(nextLeft)} due ${formatDate(nextUnpaid.due_date)}`}>
                <PaymentForm key={nextUnpaid.id} action={payInvestor.bind(null, inv.id, nextUnpaid.id)} balance={nextLeft} today={today} submitLabel="Record payout" />
              </Card>
            )}
            {held > 0.004 && (
              <Card title="Hand back principal" description={`${formatMoney(held)} of the investor's money is still held`}>
                <PaymentForm key={`principal-${held}`} action={payInvestor.bind(null, inv.id, null)} balance={held} today={today} submitLabel="Record money handed back" />
              </Card>
            )}
          </div>
        )}
      </div>
    </>
  );
}
