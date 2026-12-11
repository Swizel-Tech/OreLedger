import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Scale } from "lucide-react";
import { PaymentForm, VoidWithReason } from "@/components/money-forms";
import { ReceiptLink } from "@/components/receipt-link";
import { PageHeader } from "@/components/page-header";
import { Button, Card, EmptyState, LinkButton } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { methodLabels, type Payment, type PurchaseSummary } from "@/lib/types";
import { cn, formatDate, formatKg, formatMoney, todayISO, tonnesNumber } from "@/lib/utils";
import { voidPayment } from "../../../invoices/actions";
import { recordPurchasePayment, voidPurchase } from "../../actions";

export const metadata: Metadata = { title: "Ore purchase" };

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-[15px] font-medium">{children}</dd>
    </div>
  );
}

export default async function PurchasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [purchaseRes, payRes] = await Promise.all([
    supabase.from("purchase_summary").select("*").eq("id", id).maybeSingle(),
    supabase.from("payments").select("*").eq("purchase_id", id).is("voided_at", null).order("payment_date").order("created_at"),
  ]);
  if (!purchaseRes.data) notFound();

  const p = purchaseRes.data as PurchaseSummary;
  const payments = (payRes.data ?? []) as Payment[];
  const balance = Number(p.balance);
  const isVoid = Boolean(p.voided_at);
  const perKg = Number(p.quantity_kg) > 0 ? Number(p.total_cost) / Number(p.quantity_kg) : 0;

  return (
    <>
      <PageHeader
        back={{ href: "/purchases", label: "Purchases" }}
        title={p.purchase_no}
        description={`${p.mineral_name} bought ${formatDate(p.purchase_date)}${p.supplier_name ? ` from ${p.supplier_name}` : ""}`}
        actions={
          !isVoid &&
          (p.lot_id ? (
            <LinkButton href={`/purchases/${p.lot_id}`} variant="secondary">
              Open {p.lot_no}
            </LinkButton>
          ) : (
            <LinkButton href={`/purchases/new?purchase=${p.id}`}>
              <Scale className="size-4" aria-hidden="true" /> Weigh it in
            </LinkButton>
          ))
        }
      />

      {isVoid && (
        <p role="alert" className="mb-6 rounded-2xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger">
          Voided on {formatDate(p.voided_at)}. Reason: {p.void_reason}
        </p>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-6">
          <div className="overflow-hidden rounded-2xl bg-side text-side-ink shadow-card">
            <div className="grid gap-6 px-6 py-5 sm:grid-cols-3">
              <div>
                <p className="text-sm text-side-muted">Total cost</p>
                <p className="font-display tabular mt-1 text-3xl font-semibold leading-none text-white">{formatMoney(Number(p.total_cost))}</p>
              </div>
              <div>
                <p className="text-sm text-side-muted">Paid</p>
                <p className="font-display tabular mt-1 text-3xl font-semibold leading-none text-white">{formatMoney(Number(p.paid))}</p>
              </div>
              <div>
                <p className="text-sm text-side-muted">Still owed</p>
                <p className={cn("font-display tabular mt-1 text-3xl font-semibold leading-none", balance > 0.004 ? "text-highlight" : "text-white")}>
                  {formatMoney(balance)}
                </p>
              </div>
            </div>
          </div>

          <Card title="The purchase">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 p-5 sm:grid-cols-3">
              <Fact label="Ore">{p.mineral_name}</Fact>
              <Fact label="Quantity">
                {tonnesNumber(Number(p.quantity_kg))} tonnes
                <span className="block text-xs font-normal text-muted">{formatKg(Number(p.quantity_kg))}</span>
              </Fact>
              <Fact label="Landed cost per kg">{formatMoney(perKg)}</Fact>
              <Fact label="Supplier">
                {p.supplier_id ? (
                  <Link href={`/parties/${p.supplier_id}`} className="text-brand hover:underline">
                    {p.supplier_name}
                  </Link>
                ) : (
                  "—"
                )}
              </Fact>
              <Fact label="Site">{p.site_location ?? "—"}</Fact>
              <Fact label="Goods in">
                {p.lot_id ? (
                  <Link href={`/purchases/${p.lot_id}`} className="text-brand hover:underline">
                    {p.lot_no}
                  </Link>
                ) : (
                  <span className="font-normal text-warn">Not weighed in yet</span>
                )}
              </Fact>
              <Fact label="Price of the ore">{formatMoney(Number(p.purchase_amount))}</Fact>
              <Fact label="Transport">{formatMoney(Number(p.transport_cost))}</Fact>
              <Fact label="Other costs">{formatMoney(Number(p.other_costs))}</Fact>
              {p.notes && (
                <div className="col-span-2 sm:col-span-3">
                  <Fact label="Notes">{p.notes}</Fact>
                </div>
              )}
            </dl>
          </Card>

          {!isVoid && Number(p.paid) === 0 && !p.lot_id && (
            <VoidWithReason action={voidPurchase.bind(null, p.id)} label="Void this purchase" />
          )}
        </div>

        <div className="flex flex-col gap-6">
          {!isVoid && balance > 0.004 && (
            <Card title="Record money paid out" description={`${formatMoney(balance)} still owed`}>
              <PaymentForm action={recordPurchasePayment.bind(null, p.id)} balance={balance} today={todayISO()} submitLabel="Record payment" />
            </Card>
          )}
          <Card title="Payments">
            {payments.length === 0 ? (
              <EmptyState title="Nothing paid yet" />
            ) : (
              <ul className="divide-y divide-line">
                {payments.map((pay) => (
                  <li key={pay.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="tabular text-[15px] font-semibold">{formatMoney(Number(pay.amount))}</p>
                      <p className="truncate text-xs text-muted">
                        {formatDate(pay.payment_date)}, {methodLabels[pay.method ?? "other"] ?? "Other"}
                        {pay.reference ? `, ref ${pay.reference}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <ReceiptLink paymentId={pay.id} receiptNo={pay.receipt_no} voucher />
                      {!isVoid && (
                        <form action={voidPayment.bind(null, pay.id, null)}>
                          <Button type="submit" variant="danger" small>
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
        </div>
      </div>
    </>
  );
}
