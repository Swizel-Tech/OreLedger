import { canUse, getAccess } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";

type Row = {
  id: string;
  lot_no: string;
  arrival_date: string;
  arrival_time: string | null;
  source: string;
  settlement: string | null;
  status: string;
  net_kg: number;
  separated_on: string | null;
  customer: { name: string } | null;
  mineral: { name: string } | null;
  outputs: { weight_kg: number; destination: string; buy_price_per_kg: number | null; buy_amount: number | null; voided_at: string | null; mineral: { name: string; is_waste: boolean } | null }[];
};

const goesTo: Record<string, string> = { company_stock: "Wendish stock", returned_to_customer: "Back to customer", discarded: "Discarded" };
const statusName: Record<string, string> = { received: "Received", processing: "In separation", separated: "Separated", settled: "Settled", closed: "Closed", void: "Void" };

/**
 * Separation history as a CSV file that opens in Excel: one line for each mineral
 * that came out of each delivery. ?lot=<id> for one delivery, or ?from=&to= for a period.
 */
export async function GET(request: Request) {
  const access = await getAccess();
  if (!access) return new Response("Sign in first.", { status: 401 });
  if (!canUse(access, "lots") && !canUse(access, "reports")) return new Response("You do not have access to this.", { status: 403 });

  const url = new URL(request.url);
  const lot = url.searchParams.get("lot");
  const date = (key: string) => (/^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get(key) ?? "") ? url.searchParams.get(key) : null);
  const from = date("from");
  const to = date("to");

  const supabase = await createClient();
  let query = supabase
    .from("lots")
    .select(
      "id, lot_no, arrival_date, arrival_time, source, settlement, status, net_kg, separated_on, customer:parties!lots_customer_id_fkey(name), mineral:minerals(name), outputs:lot_outputs(weight_kg, destination, buy_price_per_kg, buy_amount, voided_at, mineral:minerals(name, is_waste))",
    )
    .is("voided_at", null)
    .order("arrival_date")
    .order("created_at")
    .limit(5000);
  if (lot && /^[0-9a-f-]{36}$/i.test(lot)) query = query.eq("id", lot);
  if (from) query = query.gte("arrival_date", from);
  if (to) query = query.lte("arrival_date", to);
  const { data, error } = await query;
  if (error) return new Response(`Could not build the file: ${error.message}`, { status: 500 });

  // A cell starting with = + - or @ would run as a formula in Excel, so it is made plain text.
  const cell = (value: string | number | null) => {
    let text = value == null ? "" : String(value);
    if (typeof value !== "number" && /^[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };
  const lines: (string | number | null)[][] = [
    ["Reference", "Arrived", "Time", "From", "Goods", "Net weight in (tonnes)", "Status", "Separated on", "Mineral out", "Weight out (kg)", "Share of load (%)", "Goes to", "Buy price (NGN per kg)", "Value bought (NGN)"],
  ];
  for (const r of (data ?? []) as unknown as Row[]) {
    const base = [r.lot_no, r.arrival_date, r.arrival_time?.slice(0, 5) ?? "", r.source === "customer" ? (r.customer?.name ?? "Customer") : "Wendish stock", r.mineral?.name ?? "", Number(r.net_kg) / 1000, statusName[r.status] ?? r.status, r.separated_on ?? ""];
    const outputs = (r.outputs ?? []).filter((o) => !o.voided_at);
    if (outputs.length === 0) {
      lines.push([...base, r.settlement === "raw_buyout" ? "Not separated (bought raw)" : "Nothing recorded yet", "", "", "", "", ""]);
      continue;
    }
    for (const o of outputs) {
      const share = Number(r.net_kg) > 0 ? Math.round((Number(o.weight_kg) / Number(r.net_kg)) * 10000) / 100 : "";
      const bought = o.destination === "company_stock" && o.buy_price_per_kg != null;
      lines.push([...base, o.mineral?.name ?? "", Number(o.weight_kg), share, o.mineral?.is_waste ? "Tailings" : (goesTo[o.destination] ?? o.destination), bought ? Number(o.buy_price_per_kg) : "", bought ? Number(o.buy_amount) : ""]);
    }
  }
  const csv = "\uFEFF" + lines.map((l) => l.map(cell).join(",")).join("\r\n");
  const name = lot && data?.length === 1 ? `Separation-${(data[0] as { lot_no: string }).lot_no}` : `wendish-separation-history${from && to ? `-${from}-to-${to}` : ""}`;

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
