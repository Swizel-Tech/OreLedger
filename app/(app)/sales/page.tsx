import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { ListSearch } from "@/components/list-search";
import { PageHeader } from "@/components/page-header";
import { Badge, Card, EmptyState, LoadProblem, LinkButton, td, th } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { invoiceStatusLabels, invoiceStatusTone, type InvoiceSummary } from "@/lib/types";
import { cn, formatDate, formatMoney } from "@/lib/utils";

export const metadata: Metadata = { title: "Sales" };

export default async function SalesPage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invoice_summary")
    .select("*")
    .eq("kind", "sale")
    .is("voided_at", null)
    .order("issue_date", { ascending: false })
    .order("invoice_no", { ascending: false })
    .limit(300);
  const sales = (data ?? []) as InvoiceSummary[];

  return (
    <>
      <PageHeader
        title="Sales"
        description="Minerals sold out of Wendish stock. Each sale creates its invoice and takes the weight off stock."
        actions={
          <LinkButton href="/sales/new">
            <Plus className="size-4" aria-hidden="true" /> New sale
          </LinkButton>
        }
      />
      <ListSearch placeholder="Search by number, buyer, date or amount" />

      {error ? (
        <LoadProblem error={error} what="sales" />
      ) : (
        <Card>
          {sales.length === 0 ? (
            <EmptyState title="No sales yet">Sell minerals from stock with “New sale”.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-line">
                  <tr>
                    <th className={th}>Invoice</th>
                    <th className={cn(th, "hidden sm:table-cell")}>Date</th>
                    <th className={th}>Buyer</th>
                    <th className={cn(th, "text-right")}>Value</th>
                    <th className={cn(th, "hidden text-right sm:table-cell")}>Balance</th>
                    <th className={th}>Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {sales.map((s) => (
                    <tr key={s.id} data-row>
                      <td className={td}>
                        <Link href={`/invoices/${s.id}`} className="whitespace-nowrap font-medium text-brand hover:underline">
                          {s.invoice_no}
                        </Link>
                        <span className="block text-xs text-muted sm:hidden">{formatDate(s.issue_date)}</span>
                      </td>
                      <td className={cn(td, "hidden whitespace-nowrap sm:table-cell")}>{formatDate(s.issue_date)}</td>
                      <td className={td}>{s.party_name}</td>
                      <td className={cn(td, "tabular whitespace-nowrap text-right")}>{formatMoney(Number(s.total))}</td>
                      <td className={cn(td, "tabular hidden whitespace-nowrap text-right font-semibold sm:table-cell")}>{formatMoney(Number(s.balance))}</td>
                      <td className={td}>
                        <Badge tone={invoiceStatusTone[s.status]}>{invoiceStatusLabels[s.status]}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </>
  );
}
