import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { ListSearch } from "@/components/list-search";
import { PageHeader } from "@/components/page-header";
import { Badge, Card, EmptyState, ErrorNote, td, th } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { movementLabels, type CustomerStock, type StockMovement } from "@/lib/types";
import { cn, formatDate, formatKg, formatTonnes, todayISO } from "@/lib/utils";
import { AdjustForm } from "./adjust-form";
import { BySupplier, loadBySupplier } from "./by-supplier";

export const metadata: Metadata = { title: "Stock" };

type StockRow = { mineral_id: string; name: string; on_hand_kg: number };
type RawRow = { lot_id: string; lot_no: string | null; mineral_id: string; kg: number };

/** A plain sentence for one stock movement, with a link to where it came from. */
function Detail({ m }: { m: StockMovement }) {
  const goods = m.lot_id ? (
    <Link href={`${m.own_goods ? "/purchases" : "/lots"}/${m.lot_id}`} className="font-medium text-brand hover:underline">
      {m.lot_no ?? "delivery"}
    </Link>
  ) : null;
  switch (m.kind) {
    case "bought":
      return <>Purchase {goods}{m.party_name ? ` from ${m.party_name}` : ""}</>;
    case "bought_raw_from_customer":
      return <>Raw ore bought from {m.party_name ?? "a customer"}, {goods}</>;
    case "into_separation":
      return <>Raw goods from {goods} put through separation</>;
    case "from_separation":
      return <>Separated from {goods}</>;
    case "bought_from_customer":
      return <>Bought from {m.party_name ?? "a customer"} after separation, {goods}</>;
    case "sold":
      return (
        <>
          Sold to {m.party_name ?? "a buyer"},{" "}
          <Link href="/sales" className="font-medium text-brand hover:underline">
            {m.sale_no ?? "sale"}
          </Link>
        </>
      );
    default:
      return <>{m.note ?? "Stock adjustment"}</>;
  }
}

export default async function StockPage({ searchParams }: { searchParams: Promise<{ tab?: string; mineral?: string }> }) {
  const { tab, mineral } = await searchParams;
  const customers = tab === "customers";
  const supabase = await createClient();

  const [stockRes, rawRes, heldRes] = await Promise.all([
    supabase.from("stock_on_hand").select("*").order("name"),
    supabase.from("stock_raw_on_hand").select("lot_id, lot_no, mineral_id, kg"),
    // Missing until the latest database update is run; the page says so.
    supabase.from("customer_stock").select("*").order("customer_name").order("since"),
  ]);
  const all = (stockRes.data ?? []) as StockRow[];
  const onHand = all.filter((s) => Number(s.on_hand_kg) !== 0);
  const total = onHand.reduce((sum, s) => sum + Number(s.on_hand_kg), 0);
  const rawByMineral = new Map<string, number>();
  for (const r of (rawRes.data ?? []) as RawRow[]) rawByMineral.set(r.mineral_id, (rawByMineral.get(r.mineral_id) ?? 0) + Number(r.kg));

  const held = (heldRes.data ?? []) as CustomerStock[];
  const heldTotal = held.reduce((sum, h) => sum + Number(h.kg), 0);
  const heldCustomers = new Set(held.map((h) => h.customer_id ?? h.customer_name)).size;

  let moves: StockMovement[] = [];
  let movesMissing = false;
  if (!customers) {
    let query = supabase.from("stock_movements").select("*").order("moved_on", { ascending: false }).order("moved_at", { ascending: false }).limit(300);
    if (mineral) query = query.eq("mineral_id", mineral);
    const res = await query;
    movesMissing = Boolean(res.error);
    moves = (res.data ?? []) as StockMovement[];
  }
  const filtered = mineral ? all.find((s) => s.mineral_id === mineral) : undefined;
  const bySupplier = customers ? null : await loadBySupplier(supabase);

  const tabs = [
    { key: "wendish", label: "Wendish stock", sub: formatTonnes(total), href: "/stock" },
    { key: "customers", label: "Customer stock", sub: formatTonnes(heldTotal), href: "/stock?tab=customers" },
  ];

  return (
    <>
      <PageHeader
        title="Stock"
        description={
          customers
            ? "Goods that belong to customers and are still in the shed. They leave this list when the customer collects them, or when Wendish buys them."
            : "What Wendish owns and can sell, and every time it went up or down: bought, separated, bought from a customer, sold."
        }
      />

      <div className="mb-6 grid max-w-xl grid-cols-2 gap-2">
        {tabs.map((t) => {
          const on = (t.key === "customers") === customers;
          return (
            <Link
              key={t.key}
              href={t.href}
              aria-current={on ? "page" : undefined}
              className={cn(
                "rounded-2xl border-2 px-4 py-3 transition",
                on ? "border-brand bg-brand/10" : "border-line bg-surface hover:border-brand/40",
              )}
            >
              <span className={cn("block text-sm font-semibold", on ? "text-brand" : "text-ink")}>{t.label}</span>
              <span className="font-display tabular block text-xl font-semibold">{t.sub}</span>
            </Link>
          );
        })}
      </div>

      {stockRes.error ? (
        <ErrorNote>Could not load stock: {stockRes.error.message}</ErrorNote>
      ) : customers ? (
        <Card
          title="In the shed for customers"
          description={held.length ? `${formatTonnes(heldTotal)} for ${heldCustomers} ${heldCustomers === 1 ? "customer" : "customers"}. Open a delivery to mark it collected.` : undefined}
        >
          {heldRes.error ? (
            <p className="px-5 py-6 text-sm text-warn">Customer stock needs the latest database update. Run it, then refresh.</p>
          ) : held.length === 0 ? (
            <EmptyState title="Nothing held for customers">A customer&apos;s goods show here from weigh-in until they are collected.</EmptyState>
          ) : (
            <>
              <div className="px-5 pt-4">
                <ListSearch placeholder="Search by customer, mineral or reference" />
              </div>
              <ul className="divide-y divide-line md:hidden">
                {held.map((h) => (
                  <li key={`${h.lot_id}-${h.state}-${h.mineral_id}`} data-row>
                    <Link href={`/lots/${h.lot_id}`} className="flex items-start justify-between gap-3 px-4 py-3.5">
                      <span className="min-w-0">
                        <span className="block truncate text-[15px] font-semibold">{h.customer_name ?? "Customer"}</span>
                        <span className="block text-sm">{h.mineral_name}</span>
                        <span className="block text-xs text-muted">
                          {h.lot_no} · since {formatDate(h.since)}
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1.5">
                        <span className="font-display tabular text-base font-semibold">{formatKg(h.kg)}</span>
                        <Badge tone={h.state === "raw" ? "warn" : "ok"}>{h.state === "raw" ? "Raw" : "Separated"}</Badge>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full">
                  <thead className="border-b border-line">
                    <tr>
                      <th className={th}>Customer</th>
                      <th className={th}>Mineral</th>
                      <th className={th}>State</th>
                      <th className={cn(th, "text-right")}>Weight</th>
                      <th className={th}>In the shed since</th>
                      <th className={th}>Delivery</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {held.map((h) => (
                      <tr key={`${h.lot_id}-${h.state}-${h.mineral_id}`} data-row>
                        <td className={cn(td, "font-medium")}>{h.customer_name ?? "—"}</td>
                        <td className={td}>{h.mineral_name}</td>
                        <td className={td}>
                          <Badge tone={h.state === "raw" ? "warn" : "ok"}>{h.state === "raw" ? "Raw, waiting for separation" : "Separated, waiting to be collected"}</Badge>
                        </td>
                        <td className={cn(td, "tabular whitespace-nowrap text-right")}>
                          <span className="font-semibold">{formatKg(h.kg)}</span>
                          <span className="block text-xs text-muted">{formatTonnes(h.kg)}</span>
                        </td>
                        <td className={cn(td, "whitespace-nowrap")}>{formatDate(h.since)}</td>
                        <td className={td}>
                          <Link href={`/lots/${h.lot_id}`} className="whitespace-nowrap font-medium text-brand hover:underline">
                            {h.lot_no}
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Card>
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="On hand" description="Tap a mineral to see only its history.">
              {onHand.length === 0 ? (
                <EmptyState title="No stock yet">Wendish stock shows here as soon as a purchase is recorded, or when it buys minerals from a customer.</EmptyState>
              ) : (
                <table className="w-full">
                  <thead className="border-b border-line">
                    <tr>
                      <th className={th}>Mineral</th>
                      <th className={cn(th, "text-right")}>Tonnes</th>
                      <th className={cn(th, "text-right")}>Kilograms</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {onHand.map((s) => {
                      const raw = Math.min(rawByMineral.get(s.mineral_id) ?? 0, Math.max(Number(s.on_hand_kg), 0));
                      return (
                        <tr key={s.mineral_id} className={cn(mineral === s.mineral_id && "bg-brand/5")}>
                          <td className={td}>
                            <Link href={`/stock?mineral=${s.mineral_id}`} className="font-medium text-brand hover:underline">
                              {s.name}
                            </Link>
                            {raw > 0 && <span className="block text-xs text-muted">{formatTonnes(raw)} as bought, not separated</span>}
                          </td>
                          <td className={cn(td, "font-display tabular text-right text-base font-semibold", Number(s.on_hand_kg) < 0 && "text-danger")}>{formatTonnes(s.on_hand_kg)}</td>
                          <td className={cn(td, "tabular text-right text-muted")}>{formatKg(s.on_hand_kg)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="border-t border-line">
                    <tr>
                      <td className={cn(td, "font-semibold")}>All minerals</td>
                      <td className={cn(td, "font-display tabular whitespace-nowrap text-right text-lg font-semibold")}>{formatTonnes(total)}</td>
                      <td className={cn(td, "tabular text-right text-muted")}>{formatKg(total)}</td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </Card>

            <Card title="Adjust stock" description="After a recount or spillage. Purchases, separation and sales are counted for you.">
              <div className="p-5">
                <AdjustForm minerals={all.map((s) => ({ id: s.mineral_id, name: s.name, on_hand_kg: Number(s.on_hand_kg) }))} today={todayISO()} />
              </div>
            </Card>
          </div>

          {bySupplier && <BySupplier data={bySupplier} canEditNotes />}

          <Card
            title={filtered ? `History: ${filtered.name}` : "History"}
            description="Newest first. Everything that added to Wendish stock or took from it."
            className="mt-6"
            actions={
              filtered ? (
                <Link href="/stock" className="text-sm font-medium text-brand hover:underline">
                  Show all minerals
                </Link>
              ) : undefined
            }
          >
            {movesMissing ? (
              <p className="px-5 py-6 text-sm text-warn">Stock history needs the latest database update. Run it, then refresh.</p>
            ) : moves.length === 0 ? (
              <EmptyState title="Nothing has moved yet">Purchases, separation, buy-outs, sales and adjustments are listed here as they happen.</EmptyState>
            ) : (
              <>
                <div className="px-5 pt-4">
                  <ListSearch placeholder="Search by mineral, reference, name or what happened" />
                </div>
                <ul className="divide-y divide-line">
                  {moves.map((m, i) => {
                    const up = Number(m.kg) > 0;
                    return (
                      <li key={`${m.kind}-${m.lot_id ?? m.sale_id ?? ""}-${m.mineral_id}-${i}`} data-row className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
                        <span className={cn("mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl", up ? "bg-ok/10 text-ok" : "bg-danger/10 text-danger")}>
                          {up ? <ArrowDownLeft className="size-4" aria-hidden="true" /> : <ArrowUpRight className="size-4" aria-hidden="true" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15px] font-semibold">
                            {movementLabels[m.kind]} · {m.mineral_name}
                          </span>
                          <span className="block text-sm text-muted">
                            <Detail m={m} />
                          </span>
                          <span className="block text-xs text-muted">{formatDate(m.moved_on)}</span>
                        </span>
                        <span className={cn("font-display tabular shrink-0 whitespace-nowrap text-right text-base font-semibold", up ? "text-ok" : "text-danger")}>
                          {up ? "+" : "−"}
                          {formatKg(Math.abs(Number(m.kg)))}
                          <span className="block text-xs font-normal text-muted">{up ? "into stock" : "out of stock"}</span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </Card>
        </>
      )}
    </>
  );
}
