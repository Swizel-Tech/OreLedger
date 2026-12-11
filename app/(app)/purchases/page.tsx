import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { ListSearch } from "@/components/list-search";
import { PageHeader } from "@/components/page-header";
import { Badge, Card, EmptyState, ErrorNote, LinkButton, td, th } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import type { Lot } from "@/lib/types";
import { cn, formatDate, formatKg, formatMoney, formatTime, tonnesNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Purchases" };

type Row = Lot & { mineral: { name: string } | null; outputs: { id: string; voided_at: string | null }[] | null };

const filters = [
  { key: "current", label: "Current" },
  { key: "void", label: "Void" },
];

/** Where the goods are now: still as bought, in separation, or separated. */
function stage(l: Row): { label: string; tone: "info" | "warn" | "ok" | "neutral" } {
  if (l.voided_at) return { label: "Void", tone: "neutral" };
  const separated = (l.outputs ?? []).some((o) => !o.voided_at);
  if (separated) return { label: l.status === "processing" ? "In separation" : "Separated", tone: l.status === "processing" ? "warn" : "ok" };
  if (l.status === "processing") return { label: "In separation", tone: "warn" };
  return { label: "In stock as bought", tone: "info" };
}

export default async function PurchasesPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
  const active = show === "void" ? "void" : "current";

  const supabase = await createClient();
  let query = supabase
    .from("lots")
    .select("*, mineral:minerals(name), outputs:lot_outputs(id, voided_at)")
    .eq("source", "own_purchase")
    .order("arrival_date", { ascending: false })
    .order("lot_no", { ascending: false })
    .limit(200);
  query = active === "void" ? query.eq("status", "void") : query.neq("status", "void");

  const [{ data, error }, { data: supplierRows }, { data: costRows }] = await Promise.all([
    query,
    supabase.from("parties").select("id, name").contains("roles", ["supplier"]),
    supabase.from("expenses").select("lot_id, amount").not("lot_id", "is", null).is("voided_at", null),
  ]);
  const rows = (data ?? []) as unknown as Row[];
  const suppliers = new Map(((supplierRows ?? []) as { id: string; name: string }[]).map((s) => [s.id, s.name]));
  const costs = new Map<string, number>();
  for (const c of (costRows ?? []) as { lot_id: string; amount: number }[]) costs.set(c.lot_id, (costs.get(c.lot_id) ?? 0) + Number(c.amount));

  const total = (l: Row) => (l.goods_price_per_tonne != null ? (Number(l.net_kg) / 1000) * Number(l.goods_price_per_tonne) : 0) + (costs.get(l.id) ?? 0);

  return (
    <>
      <PageHeader
        title="Purchases"
        description="Ore and minerals Wendish buys for itself. Each purchase goes into Wendish stock the moment it is recorded."
        actions={
          <LinkButton href="/purchases/new">
            <Plus className="size-4" aria-hidden="true" /> New purchase
          </LinkButton>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {filters.map((f) => (
          <Link
            key={f.key}
            href={f.key === "current" ? "/purchases" : `/purchases?show=${f.key}`}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium",
              active === f.key ? "border-brand bg-brand text-brand-ink" : "border-line text-muted hover:text-ink",
            )}
          >
            {f.label}
          </Link>
        ))}
      </div>

      <ListSearch placeholder="Search by reference, supplier, mineral or date" />

      {error ? (
        <ErrorNote>Could not load the purchases: {error.message}</ErrorNote>
      ) : (
        <Card>
          {rows.length === 0 ? (
            <EmptyState title="No purchases here">
              {active === "current" ? "Record what Wendish buys with “New purchase”. It shows in Wendish stock straight away." : "Nothing has been voided."}
            </EmptyState>
          ) : (
            <>
              <ul className="divide-y divide-line md:hidden">
                {rows.map((l) => {
                  const st = stage(l);
                  return (
                    <li key={l.id} data-row>
                      <Link href={`/purchases/${l.id}`} className="flex items-start justify-between gap-3 px-4 py-3.5">
                        <div className="min-w-0">
                          <p className="text-[15px] font-semibold text-brand">{l.lot_no}</p>
                          <p className="truncate text-sm">
                            {l.mineral?.name ?? "Goods"}
                            {l.supplier_id && suppliers.get(l.supplier_id) ? ` from ${suppliers.get(l.supplier_id)}` : ""}
                          </p>
                          <p className="text-xs text-muted">
                            {formatDate(l.arrival_date)}
                            {l.arrival_time ? ` at ${formatTime(l.arrival_time)}` : ""}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1.5">
                          <span className="font-display tabular text-lg font-semibold leading-none">{tonnesNumber(l.net_kg)} t</span>
                          <Badge tone={st.tone}>{st.label}</Badge>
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
                      <th className={th}>Bought</th>
                      <th className={th}>Supplier</th>
                      <th className={th}>What</th>
                      <th className={cn(th, "text-right")}>Weight (tonnes)</th>
                      <th className={cn(th, "text-right")}>Goods and costs</th>
                      <th className={th}>Now</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {rows.map((l) => {
                      const st = stage(l);
                      const cost = total(l);
                      return (
                        <tr key={l.id} data-row>
                          <td className={td}>
                            <Link href={`/purchases/${l.id}`} className="whitespace-nowrap font-medium text-brand hover:underline">
                              {l.lot_no}
                            </Link>
                          </td>
                          <td className={cn(td, "whitespace-nowrap")}>
                            {formatDate(l.arrival_date)}
                            {l.arrival_time && <span className="block text-xs text-muted">{formatTime(l.arrival_time)}</span>}
                          </td>
                          <td className={td}>{(l.supplier_id && suppliers.get(l.supplier_id)) || "—"}</td>
                          <td className={td}>{l.mineral?.name ?? "—"}</td>
                          <td className={cn(td, "tabular whitespace-nowrap text-right")}>
                            <span className="font-display text-base font-semibold">{tonnesNumber(l.net_kg)} t</span>
                            <span className="block text-xs text-muted">{formatKg(l.net_kg)}</span>
                          </td>
                          <td className={cn(td, "tabular whitespace-nowrap text-right")}>{cost > 0 ? formatMoney(cost) : "—"}</td>
                          <td className={td}>
                            <Badge tone={st.tone}>{st.label}</Badge>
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
