import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { Card, EmptyState, ErrorNote, td, th } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { cn, formatDate, formatKg, formatTonnes, todayISO } from "@/lib/utils";
import { AdjustForm } from "./adjust-form";

export const metadata: Metadata = { title: "Stock" };

type StockRow = { mineral_id: string; name: string; on_hand_kg: number };
type Adjustment = { id: string; adj_date: string; weight_kg: number; reason: string; mineral: { name: string } | null };

export default async function StockPage() {
  const supabase = await createClient();
  const [stockRes, adjRes] = await Promise.all([
    supabase.from("stock_on_hand").select("*").order("name"),
    supabase
      .from("stock_adjustments")
      .select("id, adj_date, weight_kg, reason, mineral:minerals(name)")
      .is("voided_at", null)
      .order("adj_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(20),
  ]);
  const all = (stockRes.data ?? []) as StockRow[];
  const held = all.filter((s) => Number(s.on_hand_kg) !== 0);
  const adjustments = (adjRes.data ?? []) as unknown as Adjustment[];
  const total = held.reduce((sum, s) => sum + Number(s.on_hand_kg), 0);

  return (
    <>
      <PageHeader
        title="Stock"
        description="What Wendish holds: separated buy-outs, raw ore bought as delivered, and its own goods."
      />

      {stockRes.error ? (
        <ErrorNote>Could not load stock: {stockRes.error.message}</ErrorNote>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="On hand">
            {held.length === 0 ? (
              <EmptyState title="No stock yet">
                Stock appears when Wendish buys a lot, or its own ore is separated.
              </EmptyState>
            ) : (
              <table className="w-full">
                <thead className="border-b border-line">
                  <tr>
                    <th className={th}>Mineral</th>
                    <th className={cn(th, "text-right")}>On hand</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {held.map((s) => (
                    <tr key={s.mineral_id}>
                      <td className={td}>{s.name}</td>
                      <td className={cn(td, "tabular text-right", Number(s.on_hand_kg) < 0 && "text-danger")}>
                        <span className="font-display text-base font-semibold">{formatTonnes(Number(s.on_hand_kg))}</span>
                        <span className="block text-xs text-muted">{formatKg(Number(s.on_hand_kg))}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t border-line">
                  <tr>
                    <td className={cn(td, "font-semibold")}>Total</td>
                    <td className={cn(td, "font-display tabular text-right text-lg font-semibold")}>{formatTonnes(total)}</td>
                  </tr>
                </tfoot>
              </table>
            )}
          </Card>

          <Card title="Adjust stock">
            <AdjustForm minerals={all.map((s) => ({ id: s.mineral_id, name: s.name, on_hand_kg: Number(s.on_hand_kg) }))} today={todayISO()} />
          </Card>

          <Card title="Recent adjustments" className="lg:col-span-2">
            {adjustments.length === 0 ? (
              <EmptyState title="No adjustments recorded" />
            ) : (
              <table className="w-full">
                <thead className="border-b border-line">
                  <tr>
                    <th className={th}>Date</th>
                    <th className={th}>Mineral</th>
                    <th className={cn(th, "text-right")}>Change</th>
                    <th className={th}>Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {adjustments.map((a) => (
                    <tr key={a.id}>
                      <td className={cn(td, "whitespace-nowrap")}>{formatDate(a.adj_date)}</td>
                      <td className={td}>{a.mineral?.name ?? "—"}</td>
                      <td className={cn(td, "tabular whitespace-nowrap text-right", a.weight_kg < 0 ? "text-danger" : "text-ok")}>
                        {a.weight_kg > 0 ? "+" : "−"}
                        {formatKg(Math.abs(a.weight_kg))}
                      </td>
                      <td className={td}>{a.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
