import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Scale } from "lucide-react";
import { ReceiptLink } from "@/components/receipt-link";
import { ListSearch } from "@/components/list-search";
import { PageHeader } from "@/components/page-header";
import { Card, EmptyState, LoadProblem, StatCard } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { methodLabels } from "@/lib/types";
import { cn, formatDate, formatMoney, todayISO } from "@/lib/utils";

export const metadata: Metadata = { title: "Payments" };

type Row = {
  id: string;
  payment_date: string;
  direction: "in" | "out";
  amount: number;
  method: string | null;
  reference: string | null;
  invoice_id: string | null;
  purchase_id: string | null;
  receipt_no?: string | null;
  party: { name: string } | null;
  invoice: { invoice_no: string } | null;
  purchase: { purchase_no: string } | null;
};

const filters = [
  { key: "all", label: "All" },
  { key: "in", label: "Money in" },
  { key: "out", label: "Money out" },
];

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ show?: string; when?: string }> }) {
  const { show, when } = await searchParams;
  const thisMonth = when === "month";
  const active = filters.find((f) => f.key === show)?.key ?? "all";

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payments")
    .select("*, party:parties(name), invoice:invoices(invoice_no), purchase:ore_purchases(purchase_no)")
    .is("voided_at", null)
    .order("payment_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(500);
  const all = (data ?? []) as unknown as Row[];

  const monthStart = `${todayISO().slice(0, 7)}-01`;
  const month = all.filter((p) => p.payment_date >= monthStart);
  const moneyIn = month.filter((p) => p.direction === "in").reduce((s, p) => s + Number(p.amount), 0);
  const moneyOut = month.filter((p) => p.direction === "out").reduce((s, p) => s + Number(p.amount), 0);
  const pool = thisMonth ? month : all;
  const shown = active === "all" ? pool : pool.filter((p) => p.direction === active);

  return (
    <>
      <PageHeader title="Payments" description="Every naira in and out, each tied to the invoice or purchase it paid for." />

      <div className="mb-6 grid gap-5 sm:grid-cols-3">
        <StatCard icon={ArrowDownLeft} tone="ok" label="In this month" value={formatMoney(moneyIn)} hint="Separation fees and sales received" href="/payments?show=in&when=month#list" />
        <StatCard icon={ArrowUpRight} tone="copper" label="Out this month" value={formatMoney(moneyOut)} hint="Minerals, raw ore and ore purchases paid for" href="/payments?show=out&when=month#list" />
        <StatCard icon={Scale} tone={moneyIn - moneyOut < 0 ? "danger" : "sky"} label="Net this month" value={formatMoney(moneyIn - moneyOut)} hint="Money in minus money out" href="/payments?when=month#list" />
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {filters.map((f) => (
          <Link
            key={f.key}
            href={`/payments?${f.key === "all" ? "" : `show=${f.key}&`}${thisMonth ? "when=month" : ""}`.replace(/[?&]$/, "")}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium",
              active === f.key ? "border-brand bg-brand text-brand-ink" : "border-line bg-surface text-muted hover:text-ink",
            )}
          >
            {f.label}
          </Link>
        ))}
        <Link
          href={thisMonth ? `/payments${active === "all" ? "" : `?show=${active}`}` : `/payments?${active === "all" ? "" : `show=${active}&`}when=month`}
          className={cn(
            "rounded-full border px-3 py-1 text-xs font-medium",
            thisMonth ? "border-brand bg-brand text-brand-ink" : "border-line bg-surface text-muted hover:text-ink",
          )}
        >
          This month only
        </Link>
      </div>

      <ListSearch placeholder="Search by receipt number, name, invoice, date or amount" />

      {error ? (
        <LoadProblem error={error} what="payments" />
      ) : (
        <Card id="list">
          {shown.length === 0 ? (
            <EmptyState title="No payments yet">Record a payment from an invoice or an ore purchase and it shows here.</EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {shown.map((p) => {
                const href = p.invoice_id ? `/invoices/${p.invoice_id}` : p.purchase_id ? `/purchases/order/${p.purchase_id}` : null;
                const doc = p.invoice?.invoice_no ?? p.purchase?.purchase_no ?? "Unlinked";
                const body = (
                  <>
                    <span className={cn("hidden size-10 shrink-0 place-items-center rounded-xl sm:grid", p.direction === "in" ? "bg-ok/12 text-ok" : "bg-copper/12 text-copper")}>
                      {p.direction === "in" ? <ArrowDownLeft className="size-5" aria-hidden="true" /> : <ArrowUpRight className="size-5" aria-hidden="true" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold">
                        {p.direction === "in" ? "From" : "To"} {p.party?.name ?? "—"}
                      </span>
                      <span className="block truncate text-xs text-muted">
                        {p.receipt_no ? `${p.receipt_no}, ` : ""}
                        {formatDate(p.payment_date)}, {doc}, {methodLabels[p.method ?? "other"] ?? "Other"}
                        {p.reference ? `, ref ${p.reference}` : ""}
                      </span>
                    </span>
                    <span className={cn("font-display tabular whitespace-nowrap text-[15px] font-semibold sm:text-lg", p.direction === "in" ? "text-ok" : "text-ink")}>
                      {p.direction === "in" ? "+" : "−"}
                      {formatMoney(Number(p.amount))}
                    </span>
                  </>
                );
                return (
                  <li key={p.id} data-row className="flex items-center gap-2 pr-4 transition hover:bg-surface-2">
                    {href ? (
                      <Link href={href} className="flex min-w-0 flex-1 items-center gap-3 py-3.5 pl-4 sm:gap-4 sm:pl-5">
                        {body}
                      </Link>
                    ) : (
                      <div className="flex min-w-0 flex-1 items-center gap-3 py-3.5 pl-4 sm:gap-4 sm:pl-5">{body}</div>
                    )}
                    <ReceiptLink paymentId={p.id} receiptNo={p.receipt_no} voucher={p.direction === "out"} />
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}
    </>
  );
}
