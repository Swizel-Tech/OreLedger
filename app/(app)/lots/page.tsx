import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Plus } from "lucide-react";
import { ListSearch } from "@/components/list-search";
import { DownloadButton } from "@/components/download-button";
import { PageHeader } from "@/components/page-header";
import { Badge, Card, EmptyState, ErrorNote, LinkButton, buttonClass, td, th } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { settlementLabels, statusLabels, statusTone, type Lot, type LotStatus, type WeightCheck } from "@/lib/types";
import { cn, formatDate, formatKg, formatPct, formatTime, tonnesNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Goods in" };

type Row = Lot & { customer: { name: string } | null; mineral: { name: string } | null };

const filters: { key: string; label: string; statuses?: LotStatus[] }[] = [
  { key: "open", label: "Open", statuses: ["received", "processing", "separated"] },
  { key: "settled", label: "Settled", statuses: ["settled", "closed"] },
  { key: "all", label: "All" },
  { key: "void", label: "Void", statuses: ["void"] },
];

export default async function LotsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
  const active = filters.find((f) => f.key === show) ?? filters[0];

  const supabase = await createClient();
  let query = supabase
    .from("lots")
    .select("*, customer:parties!lots_customer_id_fkey(name), mineral:minerals(name)")
    .eq("source", "customer")
    .order("arrival_date", { ascending: false })
    .order("lot_no", { ascending: false })
    .limit(200);
  if (active.statuses) query = query.in("status", active.statuses);
  else query = query.neq("status", "void");

  const [{ data, error }, { data: checkRows }] = await Promise.all([
    query,
    supabase.from("lot_weight_check").select("lot_id, recovery_pct, variance_pct, flagged"),
  ]);
  const lots = (data ?? []) as unknown as Row[];
  const checks = new Map(
    ((checkRows ?? []) as Pick<WeightCheck, "lot_id" | "recovery_pct" | "variance_pct" | "flagged">[]).map((c) => [c.lot_id, c]),
  );

  return (
    <>
      <PageHeader
        title="Goods in"
        description="Customers' truckloads, from weigh-in to settlement. Goods Wendish buys for itself are under Purchases."
        actions={
          <>
            <DownloadButton href="/lots/export" filename="wendish-separation-history.csv" mime="text/csv" className={buttonClass("secondary")}>
              Separation history
            </DownloadButton>
            <LinkButton href="/lots/new">
            <Plus className="size-4" aria-hidden="true" /> Receive goods
          </LinkButton>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {filters.map((f) => (
          <Link
            key={f.key}
            href={f.key === "open" ? "/lots" : `/lots?show=${f.key}`}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium",
              active.key === f.key ? "border-brand bg-brand text-brand-ink" : "border-line text-muted hover:text-ink",
            )}
          >
            {f.label}
          </Link>
        ))}
      </div>

      <ListSearch placeholder="Search by reference, customer, mineral, plate or date" />

      {error ? (
        <ErrorNote>Could not load the deliveries: {error.message}</ErrorNote>
      ) : (
        <Card>
          {lots.length === 0 ? (
            <EmptyState title="No goods here">
              {active.key === "open" ? "Record a customer's truckload with “Receive goods”." : "Nothing matches this filter."}
            </EmptyState>
          ) : (
            <>
            <ul className="divide-y divide-line md:hidden">
              {lots.map((l) => {
                const check = checks.get(l.id);
                return (
                  <li key={l.id} data-row>
                    <Link href={`/lots/${l.id}`} className="flex items-start justify-between gap-3 px-4 py-3.5">
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 text-[15px] font-semibold text-brand">
                          {l.lot_no}
                          {check?.flagged && <AlertTriangle className="size-4 text-danger" aria-label="Weight check flagged" />}
                        </p>
                        <p className="truncate text-sm">
                          {l.mineral?.name ?? "Ore"} from {l.customer?.name ?? "customer"}
                        </p>
                        <p className="text-xs text-muted">
                          {formatDate(l.arrival_date)}
                          {l.arrival_time ? ` at ${formatTime(l.arrival_time)}` : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        <span className="font-display tabular text-lg font-semibold leading-none">{tonnesNumber(l.net_kg)} t</span>
                        <Badge tone={statusTone[l.status]}>{statusLabels[l.status]}</Badge>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full">
                <thead className="border-b border-line">
                  <tr>
                    <th className={th}>Reference</th>
                    <th className={th}>Arrived</th>
                    <th className={th}>Customer</th>
                    <th className={th}>Ore</th>
                    <th className={cn(th, "text-right")}>Net (tonnes)</th>
                    <th className={th}>Settlement</th>
                    <th className={th}>Status</th>
                    <th className={cn(th, "text-right")}>Recovery</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {lots.map((l) => {
                    const check = checks.get(l.id);
                    return (
                      <tr key={l.id} data-row>
                        <td className={td}>
                          <Link href={`/lots/${l.id}`} className="whitespace-nowrap font-medium text-brand hover:underline">
                            {l.lot_no}
                          </Link>
                        </td>
                        <td className={cn(td, "whitespace-nowrap")}>
                          {formatDate(l.arrival_date)}
                          {l.arrival_time && <span className="block text-xs text-muted">{formatTime(l.arrival_time)}</span>}
                        </td>
                        <td className={td}>{l.customer?.name ?? "—"}</td>
                        <td className={td}>{l.mineral?.name ?? "—"}</td>
                        <td className={cn(td, "tabular whitespace-nowrap text-right")}>
                          <span className="font-display text-base font-semibold">{tonnesNumber(l.net_kg)} t</span>
                          <span className="block text-xs text-muted">{formatKg(l.net_kg)}</span>
                        </td>
                        <td className={td}>{l.settlement ? settlementLabels[l.settlement] : <span className="text-warn">Not decided</span>}</td>
                        <td className={td}>
                          <span className="flex items-center gap-1.5">
                            <Badge tone={statusTone[l.status]}>{statusLabels[l.status]}</Badge>
                            {check?.flagged && (
                              <span title={`Weight check: ${formatPct(check.variance_pct)} unaccounted`}>
                                <AlertTriangle className="size-4 text-danger" aria-label="Weight check flagged" />
                              </span>
                            )}
                          </span>
                        </td>
                        <td className={cn(td, "tabular text-right")}>
                          {check && l.status !== "received" ? formatPct(check.recovery_pct) : "—"}
                        </td>
                      </tr>
                    );
                  })}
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
