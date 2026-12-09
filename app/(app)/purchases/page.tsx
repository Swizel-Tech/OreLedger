import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { ListSearch } from "@/components/list-search";
import { PageHeader } from "@/components/page-header";
import { Badge, Card, EmptyState, LoadProblem, LinkButton, td, th } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import type { PurchaseSummary } from "@/lib/types";
import { cn, formatDate, formatMoney, formatTonnes } from "@/lib/utils";

export const metadata: Metadata = { title: "Ore purchases" };

export default async function PurchasesPage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("purchase_summary")
    .select("*")
    .is("voided_at", null)
    .order("purchase_date", { ascending: false })
    .order("purchase_no", { ascending: false })
    .limit(300);
  const purchases = (data ?? []) as PurchaseSummary[];

  return (
    <>
      <PageHeader
        title="Ore purchases"
        description="Ore Wendish buys for its own stock: where from, what it cost, and what is still owed."
        actions={
          <LinkButton href="/purchases/new">
            <Plus className="size-4" aria-hidden="true" /> New purchase
          </LinkButton>
        }
      />

      <ListSearch placeholder="Search by number, supplier, site, mineral or date" />

      {error ? (
        <LoadProblem error={error} what="purchases" />
      ) : (
        <Card>
          {purchases.length === 0 ? (
            <EmptyState title="No purchases yet">Record ore bought for Wendish stock, then weigh it in under Goods in.</EmptyState>
          ) : (
            <>
              <ul className="divide-y divide-line md:hidden">
                {purchases.map((p) => (
                  <li key={p.id} data-row>
                    <Link href={`/purchases/${p.id}`} className="flex items-start justify-between gap-3 px-4 py-3.5">
                      <div className="min-w-0">
                        <p className="text-[15px] font-semibold text-brand">{p.purchase_no}</p>
                        <p className="truncate text-sm">
                          {p.mineral_name} from {p.supplier_name ?? p.site_location ?? "supplier"}
                        </p>
                        <p className="text-xs text-muted">{formatDate(p.purchase_date)}</p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        <span className="font-display tabular text-base font-semibold">{formatMoney(Number(p.total_cost))}</span>
                        <Badge tone={Number(p.balance) > 0.004 ? "warn" : "ok"}>{Number(p.balance) > 0.004 ? "Owing" : "Paid"}</Badge>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full">
                  <thead className="border-b border-line">
                    <tr>
                      <th className={th}>Purchase</th>
                      <th className={th}>Date</th>
                      <th className={th}>From</th>
                      <th className={th}>Ore</th>
                      <th className={cn(th, "text-right")}>Quantity</th>
                      <th className={cn(th, "text-right")}>Total cost</th>
                      <th className={cn(th, "text-right")}>Still owed</th>
                      <th className={th}>Reference</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {purchases.map((p) => (
                      <tr key={p.id} data-row>
                        <td className={td}>
                          <Link href={`/purchases/${p.id}`} className="whitespace-nowrap font-medium text-brand hover:underline">
                            {p.purchase_no}
                          </Link>
                        </td>
                        <td className={cn(td, "whitespace-nowrap")}>{formatDate(p.purchase_date)}</td>
                        <td className={td}>
                          {p.supplier_name ?? "—"}
                          {p.site_location && <span className="block text-xs text-muted">{p.site_location}</span>}
                        </td>
                        <td className={td}>{p.mineral_name}</td>
                        <td className={cn(td, "tabular whitespace-nowrap text-right")}>{formatTonnes(Number(p.quantity_kg))}</td>
                        <td className={cn(td, "tabular whitespace-nowrap text-right")}>{formatMoney(Number(p.total_cost))}</td>
                        <td className={cn(td, "tabular whitespace-nowrap text-right font-semibold", Number(p.balance) > 0.004 && "text-warn")}>
                          {formatMoney(Number(p.balance))}
                        </td>
                        <td className={td}>
                          {p.lot_id ? (
                            <Link href={`/lots/${p.lot_id}`} className="whitespace-nowrap text-brand hover:underline">
                              {p.lot_no}
                            </Link>
                          ) : (
                            <Badge tone="warn">Not weighed in</Badge>
                          )}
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
