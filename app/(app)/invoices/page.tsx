import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, FileText, Plus } from "lucide-react";
import { ListSearch } from "@/components/list-search";
import { PageHeader } from "@/components/page-header";
import { Badge, Card, EmptyState, LoadProblem, LinkButton, StatCard, td, th } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { invoiceKindLabels, invoiceStatusLabels, invoiceStatusTone, type InvoiceSummary } from "@/lib/types";
import { cn, formatDate, formatMoney } from "@/lib/utils";

export const metadata: Metadata = { title: "Invoices" };

const filters = [
  { key: "open", label: "Outstanding" },
  { key: "in", label: "To collect" },
  { key: "out", label: "To pay" },
  { key: "paid", label: "Paid" },
  { key: "all", label: "All" },
  { key: "void", label: "Void" },
];

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
  const active = filters.find((f) => f.key === show)?.key ?? "open";

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invoice_summary")
    .select("*")
    .order("issue_date", { ascending: false })
    .order("invoice_no", { ascending: false })
    .limit(500);
  const all = (data ?? []) as InvoiceSummary[];
  const live = all.filter((i) => !i.voided_at);
  const unpaid = live.filter((i) => Number(i.balance) > 0.004);

  const toCollect = unpaid.filter((i) => i.direction === "in").reduce((s, i) => s + Number(i.balance), 0);
  const toPay = unpaid.filter((i) => i.direction === "out").reduce((s, i) => s + Number(i.balance), 0);

  const shown =
    active === "open"
      ? unpaid
      : active === "in"
        ? unpaid.filter((i) => i.direction === "in")
        : active === "out"
          ? unpaid.filter((i) => i.direction === "out")
          : active === "paid"
            ? live.filter((i) => i.status === "paid")
            : active === "void"
              ? all.filter((i) => i.voided_at)
              : live;

  return (
    <>
      <PageHeader
        title="Invoices"
        description="Invoices to customers and settlement statements for what Wendish buys."
        actions={
          <LinkButton href="/invoices/new">
            <Plus className="size-4" aria-hidden="true" /> New invoice
          </LinkButton>
        }
      />

      <div className="mb-6 grid gap-5 sm:grid-cols-3">
        <StatCard icon={ArrowDownLeft} tone="ok" label="Owed to Wendish" value={formatMoney(toCollect)} hint="Unpaid invoices to customers and buyers" href="/invoices?show=in" />
        <StatCard icon={ArrowUpRight} tone="copper" label="Wendish owes" value={formatMoney(toPay)} hint="Unpaid buy-outs and raw ore purchases" href="/invoices?show=out" />
        <StatCard icon={FileText} tone="slate" label="Outstanding documents" value={String(unpaid.length)} hint="Invoices and statements not fully paid" href="/invoices?show=open#list" />
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {filters.map((f) => (
          <Link
            key={f.key}
            href={f.key === "open" ? "/invoices" : `/invoices?show=${f.key}`}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium",
              active === f.key ? "border-brand bg-brand text-brand-ink" : "border-line bg-surface text-muted hover:text-ink",
            )}
          >
            {f.label}
          </Link>
        ))}
      </div>

      <ListSearch placeholder="Search by number, name, reference, date or amount" />

      {error ? (
        <LoadProblem error={error} what="invoices" />
      ) : (
        <Card id="list">
          {shown.length === 0 ? (
            <EmptyState title={active === "open" ? "Nothing outstanding" : "No invoices here"}>
              Invoices are created from a delivery, from a sale, or with “New invoice”.
            </EmptyState>
          ) : (
            <>
              <ul className="divide-y divide-line md:hidden">
                {shown.map((i) => (
                  <li key={i.id} data-row>
                    <Link href={`/invoices/${i.id}`} className="flex items-start justify-between gap-3 px-4 py-3.5">
                      <div className="min-w-0">
                        <p className="text-[15px] font-semibold text-brand">{i.invoice_no}</p>
                        <p className="truncate text-sm">{i.party_name}</p>
                        <p className="text-xs text-muted">
                          {invoiceKindLabels[i.kind]}, {formatDate(i.issue_date)}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        <span className="font-display tabular text-base font-semibold">{formatMoney(Number(i.balance > 0.004 ? i.balance : i.total))}</span>
                        <Badge tone={invoiceStatusTone[i.status]}>{invoiceStatusLabels[i.status]}</Badge>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full">
                  <thead className="border-b border-line">
                    <tr>
                      <th className={th}>Number</th>
                      <th className={th}>Date</th>
                      <th className={th}>Who</th>
                      <th className={th}>For</th>
                      <th className={th}>Money</th>
                      <th className={cn(th, "text-right")}>Total</th>
                      <th className={cn(th, "text-right")}>Balance</th>
                      <th className={th}>Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {shown.map((i) => (
                      <tr key={i.id} data-row>
                        <td className={td}>
                          <Link href={`/invoices/${i.id}`} className="whitespace-nowrap font-medium text-brand hover:underline">
                            {i.invoice_no}
                          </Link>
                        </td>
                        <td className={cn(td, "whitespace-nowrap")}>{formatDate(i.issue_date)}</td>
                        <td className={td}>{i.party_name}</td>
                        <td className={td}>
                          {invoiceKindLabels[i.kind]}
                          {i.lot_no && <span className="block text-xs text-muted">{i.lot_no}</span>}
                        </td>
                        <td className={cn(td, "whitespace-nowrap")}>
                          {i.direction === "in" ? (
                            <span className="inline-flex items-center gap-1 text-ok">
                              <ArrowDownLeft className="size-4" aria-hidden="true" /> Coming in
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-copper">
                              <ArrowUpRight className="size-4" aria-hidden="true" /> Going out
                            </span>
                          )}
                        </td>
                        <td className={cn(td, "tabular whitespace-nowrap text-right")}>{formatMoney(Number(i.total))}</td>
                        <td className={cn(td, "tabular whitespace-nowrap text-right font-semibold")}>{formatMoney(Number(i.balance))}</td>
                        <td className={td}>
                          <Badge tone={invoiceStatusTone[i.status]}>{invoiceStatusLabels[i.status]}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Card>
      )}
    </>
  );
}
