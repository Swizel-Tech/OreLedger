import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Eye } from "lucide-react";
import { ActionlessNote } from "./parts";
import { PaymentForm, VoidWithReason } from "@/components/money-forms";
import { ReceiptLink } from "@/components/receipt-link";
import { DownloadButton } from "@/components/download-button";
import { PageHeader } from "@/components/page-header";
import { Badge, Button, Card, EmptyState, buttonClass, td, th } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import {
  invoiceStatusLabels,
  invoiceStatusTone,
  invoiceTitle,
  methodLabels,
  type InvoiceItem,
  type InvoiceSummary,
  type Payment,
} from "@/lib/types";
import { cn, formatDate, formatMoney, todayISO } from "@/lib/utils";
import { recordPayment, voidInvoice, voidPayment } from "../actions";

export const metadata: Metadata = { title: "Invoice" };

const qty = new Intl.NumberFormat("en-NG", { maximumFractionDigits: 3 });

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [invRes, itemsRes, payRes, settingsRes] = await Promise.all([
    supabase.from("invoice_summary").select("*").eq("id", id).maybeSingle(),
    supabase.from("invoice_items").select("*").eq("invoice_id", id).order("sort_order"),
    supabase.from("payments").select("*").eq("invoice_id", id).is("voided_at", null).order("payment_date").order("created_at"),
    supabase.from("settings").select("*").maybeSingle(),
  ]);
  if (!invRes.data) notFound();

  const inv = invRes.data as InvoiceSummary;
  const items = (itemsRes.data ?? []) as InvoiceItem[];
  const payments = (payRes.data ?? []) as Payment[];
  const biz = settingsRes.data ?? {};
  const isVoid = Boolean(inv.voided_at);
  const balance = Number(inv.balance);
  const incoming = inv.direction === "in";
  const title = invoiceTitle(inv);

  return (
    <>
      <PageHeader
        back={{ href: "/invoices", label: "Invoices" }}
        title={`${title} ${inv.invoice_no}`}
        description={
          incoming ? `${inv.party_name} pays Wendish.` : `Wendish pays ${inv.party_name}.`
        }
        actions={
          <>
            <a href={`/invoices/${inv.id}/pdf`} target="_blank" rel="noopener" className={buttonClass("secondary")}>
              <Eye className="size-4" aria-hidden="true" /> View
            </a>
            <DownloadButton href={`/invoices/${inv.id}/pdf`} filename={`${inv.invoice_no}.pdf`} className={buttonClass("primary")}>
              Download PDF
            </DownloadButton>
          </>
        }
      />

      {isVoid && (
        <p role="alert" className="mb-6 rounded-2xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger">
          Voided on {formatDate(inv.voided_at)}. Reason: {inv.void_reason}
        </p>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        {/* The document, laid out the way the PDF prints. */}
        <article className="overflow-hidden rounded-2xl glass">
          <header className="flex flex-wrap items-start justify-between gap-6 bg-side px-6 py-6 text-side-ink sm:px-8">
            <div>
              <p className="font-display text-2xl font-semibold text-white">{biz.business_name ?? "Wendish Global Limited"}</p>
              {biz.rc_number && <p className="text-sm text-side-muted">RC {biz.rc_number}</p>}
              {biz.address && <p className="mt-1 max-w-xs whitespace-pre-line text-sm text-side-muted">{biz.address}</p>}
              {(biz.phone || biz.email) && (
                <p className="text-sm text-side-muted">{[biz.phone, biz.email].filter(Boolean).join(" | ")}</p>
              )}
            </div>
            <div className="text-right">
              <p className="font-display text-3xl font-semibold text-highlight">{title}</p>
              <p className="tabular mt-1 text-sm text-white">{inv.invoice_no}</p>
            </div>
          </header>

          <div className="grid gap-6 px-6 py-6 sm:grid-cols-2 sm:px-8">
            <div>
              <p className="text-xs text-muted">{incoming ? "Billed to" : "Payable to"}</p>
              <Link href={`/parties/${inv.party_id}`} className="font-display text-xl font-semibold hover:underline">
                {inv.party_name}
              </Link>
              {inv.lot_id && (
                <p className="mt-1 text-sm text-muted">
                  For delivery{" "}
                  <Link href={`/lots/${inv.lot_id}`} className="font-medium text-brand hover:underline">
                    {inv.lot_no}
                  </Link>
                </p>
              )}
            </div>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:justify-self-end">
              <div>
                <dt className="text-xs text-muted">Date</dt>
                <dd className="font-medium">{formatDate(inv.issue_date)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Due</dt>
                <dd className="font-medium">{inv.due_date ? formatDate(inv.due_date) : "On receipt"}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-muted">Status</dt>
                <dd className="mt-0.5">
                  <Badge tone={invoiceStatusTone[inv.status]}>{invoiceStatusLabels[inv.status]}</Badge>
                </dd>
              </div>
            </dl>
          </div>

          <div className="overflow-x-auto border-y border-line">
            <table className="w-full">
              <thead className="bg-surface-2">
                <tr>
                  <th className={cn(th, "sm:pl-8")}>Description</th>
                  <th className={cn(th, "text-right")}>Quantity</th>
                  <th className={cn(th, "hidden text-right sm:table-cell")}>Rate</th>
                  <th className={cn(th, "text-right sm:pr-8")}>Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {items.map((it) => (
                  <tr key={it.id}>
                    <td className={cn(td, "sm:pl-8")}>{it.description}</td>
                    <td className={cn(td, "tabular whitespace-nowrap text-right")}>
                      {qty.format(Number(it.quantity))} {it.unit ?? ""}
                    </td>
                    <td className={cn(td, "tabular hidden whitespace-nowrap text-right sm:table-cell")}>{formatMoney(Number(it.unit_price))}</td>
                    <td className={cn(td, "tabular whitespace-nowrap text-right font-medium sm:pr-8", Number(it.amount) < 0 && "text-danger")}>
                      {formatMoney(Number(it.amount))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end px-6 py-6 sm:px-8">
            <dl className="w-full max-w-xs space-y-2 text-sm">
              <div className="flex justify-between gap-6">
                <dt className="text-muted">Total</dt>
                <dd className="tabular font-semibold">{formatMoney(Number(inv.total))}</dd>
              </div>
              <div className="flex justify-between gap-6">
                <dt className="text-muted">Paid</dt>
                <dd className="tabular">{formatMoney(Number(inv.paid))}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-6 border-t border-line pt-3">
                <dt className="font-medium">{incoming ? "Balance due" : "Still to pay"}</dt>
                <dd className={cn("font-display tabular text-2xl font-semibold", balance <= 0.004 && "text-ok")}>{formatMoney(balance)}</dd>
              </div>
            </dl>
          </div>

          {(inv.notes || (incoming && biz.account_number) || biz.invoice_footer) && (
            <footer className="grid gap-4 border-t border-line bg-surface-2 px-6 py-5 text-sm sm:grid-cols-2 sm:px-8">
              {incoming && biz.account_number && (
                <div>
                  <p className="text-xs text-muted">Pay into</p>
                  <p className="font-medium">{biz.bank_name}</p>
                  <p className="tabular">{biz.account_number}</p>
                  <p className="text-muted">{biz.account_name}</p>
                </div>
              )}
              {(inv.notes || biz.invoice_footer) && (
                <div>
                  {inv.notes && <p className="whitespace-pre-line">{inv.notes}</p>}
                  {biz.invoice_footer && <p className="mt-1 whitespace-pre-line text-muted">{biz.invoice_footer}</p>}
                </div>
              )}
            </footer>
          )}
        </article>

        <div className="flex flex-col gap-6">
          {!isVoid && balance > 0.004 && (
            <Card title={incoming ? "Record money received" : "Record money paid out"} description={`${formatMoney(balance)} outstanding`}>
              <PaymentForm
                action={recordPayment.bind(null, inv.id)}
                balance={balance}
                today={todayISO()}
                submitLabel={incoming ? "Record receipt" : "Record payment"}
              />
            </Card>
          )}
          {!isVoid && balance <= 0.004 && Number(inv.paid) > 0 && <ActionlessNote>Paid in full. Nothing more to do here.</ActionlessNote>}

          <Card title="Payments">
            {payments.length === 0 ? (
              <EmptyState title="No payments yet" />
            ) : (
              <ul className="divide-y divide-line">
                {payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="tabular text-[15px] font-semibold">{formatMoney(Number(p.amount))}</p>
                      <p className="truncate text-xs text-muted">
                        {formatDate(p.payment_date)}, {methodLabels[p.method ?? "other"] ?? "Other"}
                        {p.reference ? `, ref ${p.reference}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <ReceiptLink paymentId={p.id} receiptNo={p.receipt_no} voucher={!incoming} />
                      {!isVoid && (
                        <form action={voidPayment.bind(null, p.id, inv.id)}>
                          <Button type="submit" variant="danger" small title="Remove this payment (kept in the audit log)">
                            Remove
                          </Button>
                        </form>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {!isVoid && Number(inv.paid) === 0 && (
            <VoidWithReason action={voidInvoice.bind(null, inv.id)} label="Void this document" placeholder="e.g. wrong customer" />
          )}
        </div>
      </div>
    </>
  );
}
