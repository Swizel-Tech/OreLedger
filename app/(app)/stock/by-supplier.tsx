import Link from "next/link";
import { ChevronDown, Truck } from "lucide-react";
import { Badge, Card, EmptyState } from "@/components/ui";
import type { createClient } from "@/lib/supabase/server";
import { cn, formatDate, formatMoney, formatTonnes } from "@/lib/utils";
import { SupplierNote } from "./supplier-note";

type Supabase = Awaited<ReturnType<typeof createClient>>;

type Load = {
  id: string;
  lot_no: string | null;
  arrival_date: string;
  net_kg: number;
  status: string;
  goods_price_per_tonne: number | null;
  supplier_id: string | null;
  input_mineral_id: string;
  mineral: { name: string } | null;
};

type SupplierRow = {
  key: string;
  supplierId: string | null;
  name: string;
  notes: string | null;
  loads: Load[];
  kg: number;
  unseparatedKg: number;
  goodsCost: number;
  extraCost: number;
  separatedInKg: number;
  mineralsOutKg: number;
  flagged: number;
};

/** Goods Wendish bought, grouped by mineral and then by supplier, so good and bad suppliers stand out. */
export async function loadBySupplier(supabase: Supabase) {
  const lotsRes = await supabase
    .from("lots")
    .select("id, lot_no, arrival_date, net_kg, status, goods_price_per_tonne, supplier_id, input_mineral_id, mineral:minerals(name)")
    .eq("source", "own_purchase")
    .is("voided_at", null)
    .order("arrival_date", { ascending: false })
    .limit(2000);
  if (lotsRes.error) return { ready: false as const, groups: [] };
  const loads = (lotsRes.data ?? []) as unknown as Load[];
  const ids = loads.map((l) => l.id);
  const supplierIds = [...new Set(loads.map((l) => l.supplier_id).filter(Boolean))] as string[];

  const [partiesRes, costsRes, outRes, checkRes] = await Promise.all([
    supplierIds.length ? supabase.from("parties").select("id, name, notes").in("id", supplierIds) : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("expenses").select("lot_id, amount").in("lot_id", ids).is("voided_at", null) : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("lot_outputs").select("lot_id, weight_kg, mineral:minerals(is_waste)").in("lot_id", ids).is("voided_at", null) : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("lot_weight_check").select("lot_id, flagged").in("lot_id", ids) : Promise.resolve({ data: [] }),
  ]);

  const parties = new Map(((partiesRes.data ?? []) as { id: string; name: string; notes: string | null }[]).map((p) => [p.id, p]));
  const costBy = new Map<string, number>();
  for (const c of (costsRes.data ?? []) as { lot_id: string; amount: number }[]) costBy.set(c.lot_id, (costBy.get(c.lot_id) ?? 0) + Number(c.amount));
  const outBy = new Map<string, number>();
  for (const o of (outRes.data ?? []) as unknown as { lot_id: string; weight_kg: number; mineral: { is_waste: boolean } | null }[]) {
    if (o.mineral?.is_waste) continue;
    outBy.set(o.lot_id, (outBy.get(o.lot_id) ?? 0) + Number(o.weight_kg));
  }
  const flaggedLots = new Set(((checkRes.data ?? []) as { lot_id: string; flagged: boolean | null }[]).filter((c) => c.flagged).map((c) => c.lot_id));

  const groups = new Map<string, { mineralId: string; mineral: string; suppliers: Map<string, SupplierRow> }>();
  for (const l of loads) {
    const g = groups.get(l.input_mineral_id) ?? { mineralId: l.input_mineral_id, mineral: l.mineral?.name ?? "Goods", suppliers: new Map() };
    const key = l.supplier_id ?? "none";
    const p = l.supplier_id ? parties.get(l.supplier_id) : undefined;
    const row: SupplierRow = g.suppliers.get(key) ?? {
      key,
      supplierId: l.supplier_id,
      name: p?.name ?? "Supplier not recorded",
      notes: p?.notes ?? null,
      loads: [],
      kg: 0,
      unseparatedKg: 0,
      goodsCost: 0,
      extraCost: 0,
      separatedInKg: 0,
      mineralsOutKg: 0,
      flagged: 0,
    };
    const kg = Number(l.net_kg);
    row.loads.push(l);
    row.kg += kg;
    if (l.status === "received") row.unseparatedKg += kg;
    if (l.goods_price_per_tonne != null) row.goodsCost += (kg / 1000) * Number(l.goods_price_per_tonne);
    row.extraCost += costBy.get(l.id) ?? 0;
    if (outBy.has(l.id)) {
      row.separatedInKg += kg;
      row.mineralsOutKg += outBy.get(l.id) ?? 0;
    }
    if (flaggedLots.has(l.id)) row.flagged += 1;
    g.suppliers.set(key, row);
    groups.set(l.input_mineral_id, g);
  }

  return {
    ready: true as const,
    groups: [...groups.values()]
      .map((g) => ({ ...g, rows: [...g.suppliers.values()].sort((a, b) => b.kg - a.kg) }))
      .sort((a, b) => b.rows.reduce((s, r) => s + r.kg, 0) - a.rows.reduce((s, r) => s + r.kg, 0)),
  };
}

export function BySupplier({ data, canEditNotes }: { data: Awaited<ReturnType<typeof loadBySupplier>>; canEditNotes: boolean }) {
  return (
    <Card title="Bought by supplier" description="Each mineral Wendish bought, split by who it came from. Compare price, landed cost and how much mineral their goods gave." className="mt-6">
      {!data.ready ? (
        <p className="px-5 py-6 text-sm text-warn">Needs the latest database update. Run it, then refresh.</p>
      ) : data.groups.length === 0 ? (
        <EmptyState title="No purchases yet">Once Wendish buys goods, each supplier shows here with what they sold and how it turned out.</EmptyState>
      ) : (
        <div className="divide-y divide-line">
          {data.groups.map((g) => {
            const totalKg = g.rows.reduce((s, r) => s + r.kg, 0);
            const totalCost = g.rows.reduce((s, r) => s + r.goodsCost + r.extraCost, 0);
            return (
              <section key={g.mineralId} className="px-4 py-5 sm:px-5">
                <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h3 className="font-display text-lg font-semibold">{g.mineral}</h3>
                  <p className="text-sm text-muted">
                    <span className="font-display tabular text-base font-semibold text-ink">{formatTonnes(totalKg)}</span> from {g.rows.length}{" "}
                    {g.rows.length === 1 ? "supplier" : "suppliers"}
                    {totalCost > 0 ? ` · ${formatMoney(totalCost)} landed` : ""}
                  </p>
                </header>

                <ul className="mt-3 grid gap-3">
                  {g.rows.map((r) => {
                    const share = totalKg > 0 ? (r.kg / totalKg) * 100 : 0;
                    const landed = r.goodsCost + r.extraCost;
                    const perT = r.kg > 0 && landed > 0 ? landed / (r.kg / 1000) : null;
                    const pricePerT = r.kg > 0 && r.goodsCost > 0 ? r.goodsCost / (r.kg / 1000) : null;
                    const recovery = r.separatedInKg > 0 ? (r.mineralsOutKg / r.separatedInKg) * 100 : null;
                    return (
                      <li key={r.key} className="rounded-2xl border border-line bg-surface-2/60">
                        <div className="p-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
                                <Truck className="size-4 text-muted" aria-hidden="true" />
                                {r.supplierId ? (
                                  <Link href={`/parties/${r.supplierId}`} className="hover:underline">
                                    {r.name}
                                  </Link>
                                ) : (
                                  <span className="text-muted">{r.name}</span>
                                )}
                                {r.flagged > 0 && <Badge tone="warn">{r.flagged} weight {r.flagged === 1 ? "issue" : "issues"}</Badge>}
                              </p>
                              <p className="mt-0.5 text-xs text-muted">
                                {r.loads.length} {r.loads.length === 1 ? "load" : "loads"}, last on {formatDate(r.loads[0].arrival_date)}
                              </p>
                            </div>
                            <p className="font-display tabular text-xl font-semibold">{formatTonnes(r.kg)}</p>
                          </div>
                          <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-line/60">
                            <span className="block h-full rounded-full bg-gradient-to-r from-highlight to-brand" style={{ width: `${Math.max(share, 1)}%` }} />
                          </div>
                          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
                            <div>
                              <dt className="text-xs text-muted">Not yet separated</dt>
                              <dd className="tabular font-semibold">{formatTonnes(r.unseparatedKg)}</dd>
                            </div>
                            <div>
                              <dt className="text-xs text-muted">Price paid a tonne</dt>
                              <dd className="tabular font-semibold">{pricePerT != null ? formatMoney(pricePerT) : "—"}</dd>
                            </div>
                            <div>
                              <dt className="text-xs text-muted">Landed cost a tonne</dt>
                              <dd className="tabular font-semibold">{perT != null ? formatMoney(perT) : "—"}</dd>
                            </div>
                            <div>
                              <dt className="text-xs text-muted">Mineral it gave</dt>
                              <dd className={cn("tabular font-semibold", recovery == null && "text-muted")}>
                                {recovery != null ? `${recovery.toLocaleString("en-NG", { maximumFractionDigits: 1 })}%` : "Not separated yet"}
                              </dd>
                            </div>
                          </dl>
                          <SupplierNote supplierId={r.supplierId} notes={r.notes} canEdit={canEditNotes} />
                        </div>

                        <details className="group border-t border-line">
                          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-2.5 text-sm font-medium text-brand">
                            See the {r.loads.length === 1 ? "load" : `${r.loads.length} loads`}
                            <ChevronDown className="size-4 transition group-open:rotate-180" aria-hidden="true" />
                          </summary>
                          <ul className="divide-y divide-line border-t border-line">
                            {r.loads.map((l) => (
                              <li key={l.id}>
                                <Link href={`/purchases/${l.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5 text-sm hover:bg-surface">
                                  <span>
                                    <span className="font-medium text-brand">{l.lot_no}</span>
                                    <span className="text-muted"> · {formatDate(l.arrival_date)}</span>
                                  </span>
                                  <span className="tabular">
                                    {formatTonnes(l.net_kg)}
                                    {l.goods_price_per_tonne != null ? <span className="text-muted"> at {formatMoney(Number(l.goods_price_per_tonne))}/t</span> : null}
                                  </span>
                                </Link>
                              </li>
                            ))}
                          </ul>
                        </details>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </Card>
  );
}
