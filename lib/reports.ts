import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { StockMovement } from "@/lib/types";
import { todayISO } from "@/lib/utils";

export type Period = { key: string; label: string; from: string; to: string };

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Works out the dates for a report from the page address (?period=… or ?from=…&to=…). */
export function resolvePeriod(params: { period?: string; from?: string; to?: string }): Period {
  const today = todayISO();
  const [y, m] = today.split("-").map(Number);
  const valid = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const from = valid(params.from);
  const to = valid(params.to);
  if (from && to && from <= to) return { key: "custom", label: "Chosen dates", from, to };

  switch (params.period) {
    case "last-month":
      return { key: "last-month", label: "Last month", from: iso(new Date(Date.UTC(y, m - 2, 1))), to: iso(new Date(Date.UTC(y, m - 1, 0))) };
    case "year":
      return { key: "year", label: `This year (${y})`, from: `${y}-01-01`, to: today };
    case "all":
      return { key: "all", label: "All time", from: "2000-01-01", to: today };
    default:
      return { key: "month", label: "This month", from: `${today.slice(0, 7)}-01`, to: today };
  }
}

/** One line of the money ledger: every naira in or out, whatever section it came from. */
export type LedgerLine = {
  date: string;
  /** Group used for the totals. */
  group: "fees" | "sales" | "other_in" | "investor_in" | "ore" | "other_out" | "salaries" | "wages" | "expenses" | "investor_payout" | "investor_back";
  type: string;
  document: string;
  name: string;
  detail: string;
  direction: "in" | "out";
  amount: number;
};

export const groupLabels: Record<LedgerLine["group"], string> = {
  fees: "Separation fees received",
  sales: "Mineral sales received",
  other_in: "Other money received",
  investor_in: "Money paid in by investors",
  ore: "Ore and minerals bought",
  other_out: "Other payments made",
  salaries: "Staff salaries",
  wages: "Daily labour",
  expenses: "Running expenses",
  investor_payout: "Payouts to investors",
  investor_back: "Principal handed back to investors",
};

type PayRow = {
  payment_date: string;
  direction: "in" | "out";
  amount: number;
  method: string | null;
  reference: string | null;
  receipt_no: string | null;
  investment_id: string | null;
  dividend_id: string | null;
  purchase_id: string | null;
  party: { name: string } | null;
  invoice: { invoice_no: string; kind: string } | null;
  purchase: { purchase_no: string } | null;
};

/**
 * Everything the report needs for a period. Sections the signed-in person cannot
 * open simply come back empty, because the database hides those rows.
 */
export async function loadReport(supabase: SupabaseClient, period: Period) {
  const { from, to } = period;
  const [pay, sal, lab, exp, lots, stock, owed, moves, held] = await Promise.all([
    supabase
      .from("payments")
      .select("payment_date, direction, amount, method, reference, receipt_no, investment_id, dividend_id, purchase_id, party:parties(name), invoice:invoices(invoice_no, kind), purchase:ore_purchases(purchase_no)")
      .is("voided_at", null)
      .gte("payment_date", from)
      .lte("payment_date", to)
      .order("payment_date")
      .limit(5000),
    supabase.from("salary_payments").select("payment_date, amount, kind, reference, staff:staff(full_name)").is("voided_at", null).gte("payment_date", from).lte("payment_date", to).limit(5000),
    supabase.from("labour_entries").select("work_date, amount, worker_name, task").is("voided_at", null).gte("work_date", from).lte("work_date", to).limit(10000),
    supabase.from("expenses").select("expense_date, amount, category, description, paid_to, lot_id, lot:lots(source, lot_no)").is("voided_at", null).gte("expense_date", from).lte("expense_date", to).limit(5000),
    supabase.from("lots").select("lot_no, net_kg, status, source, arrival_date, goods_price_per_tonne, purchase_id").is("voided_at", null).gte("arrival_date", from).lte("arrival_date", to).limit(5000),
    supabase.from("stock_on_hand").select("*").order("name"),
    supabase.from("invoice_summary").select("direction, balance").is("voided_at", null).gt("balance", 0.004).limit(2000),
    // Both are missing until the latest database update is run; the report then leaves those sections empty.
    supabase.from("stock_movements").select("*").gte("moved_on", from).lte("moved_on", to).order("moved_on").order("moved_at").limit(10000),
    supabase.from("customer_stock").select("customer_name, mineral_name, state, kg").limit(5000),
  ]);

  const ledger: LedgerLine[] = [];
  for (const p of (pay.data ?? []) as unknown as PayRow[]) {
    const kind = p.invoice?.kind;
    let group: LedgerLine["group"];
    let type: string;
    if (p.direction === "in") {
      if (p.investment_id) [group, type] = ["investor_in", "Investment paid in"];
      else if (kind === "separation_fee") [group, type] = ["fees", "Separation fee"];
      else if (kind === "sale") [group, type] = ["sales", "Mineral sale"];
      else [group, type] = ["other_in", "Other receipt"];
    } else if (p.dividend_id) [group, type] = ["investor_payout", "Investor payout"];
    else if (p.investment_id) [group, type] = ["investor_back", "Principal handed back"];
    else if (p.purchase_id || kind === "buyout_settlement" || kind === "raw_purchase") [group, type] = ["ore", p.purchase_id ? "Ore purchase" : kind === "raw_purchase" ? "Raw ore bought" : "Minerals bought"];
    else [group, type] = ["other_out", "Other payment"];
    ledger.push({
      date: p.payment_date,
      group,
      type,
      document: [p.receipt_no, p.invoice?.invoice_no ?? p.purchase?.purchase_no].filter(Boolean).join(" / "),
      name: p.party?.name ?? "",
      detail: p.reference ? `Ref ${p.reference}` : "",
      direction: p.direction,
      amount: Number(p.amount),
    });
  }
  type Sal = { payment_date: string; amount: number; kind: string; reference: string | null; staff: { full_name: string } | null };
  for (const s of (sal.data ?? []) as unknown as Sal[]) {
    ledger.push({ date: s.payment_date, group: "salaries", type: `Staff ${s.kind}`, document: "", name: s.staff?.full_name ?? "", detail: s.reference ? `Ref ${s.reference}` : "", direction: "out", amount: Number(s.amount) });
  }
  type Lab = { work_date: string; amount: number; worker_name: string; task: string };
  for (const l of (lab.data ?? []) as Lab[]) {
    ledger.push({ date: l.work_date, group: "wages", type: "Daily labour", document: "", name: l.worker_name, detail: l.task, direction: "out", amount: Number(l.amount) });
  }
  type Exp = { expense_date: string; amount: number; category: string; description: string | null; paid_to: string | null; lot_id?: string | null; lot?: { source: string; lot_no: string | null } | null };
  const allExpenses = (exp.data ?? []) as unknown as Exp[];
  // Transport, loading, levies and the like on goods Wendish bought are part of what the goods cost,
  // not running costs of the shed.
  const expenses = allExpenses.filter((e) => e.lot?.source !== "own_purchase");
  for (const e of allExpenses) {
    const onPurchase = e.lot?.source === "own_purchase";
    ledger.push({
      date: e.expense_date,
      group: onPurchase ? "ore" : "expenses",
      type: onPurchase ? `Cost on goods bought: ${e.category}` : `Expense: ${e.category}`,
      document: onPurchase ? (e.lot?.lot_no ?? "") : "",
      name: e.paid_to ?? "",
      detail: e.description ?? "",
      direction: "out",
      amount: Number(e.amount),
    });
  }
  // Goods Wendish bought itself, priced per tonne on the delivery, count as bought on the
  // day they arrived. A delivery tied to an ore purchase is counted through that purchase.
  type Bought = { lot_no: string | null; net_kg: number; arrival_date: string; goods_price_per_tonne: number | null; purchase_id: string | null };
  for (const l of (lots.data ?? []) as unknown as Bought[]) {
    if (l.goods_price_per_tonne == null || l.purchase_id) continue;
    const tonnes = Number(l.net_kg) / 1000;
    const amount = Math.round(tonnes * Number(l.goods_price_per_tonne) * 100) / 100;
    if (amount <= 0) continue;
    ledger.push({ date: l.arrival_date, group: "ore", type: "Goods bought", document: l.lot_no ?? "", name: "", detail: `${tonnes.toLocaleString("en-NG", { maximumFractionDigits: 3 })} tonnes at ${Number(l.goods_price_per_tonne).toLocaleString("en-NG")} a tonne`, direction: "out", amount });
  }
  ledger.sort((a, b) => a.date.localeCompare(b.date));

  const total = (group: LedgerLine["group"]) => ledger.filter((l) => l.group === group).reduce((sum, l) => sum + l.amount, 0);
  const totals = Object.fromEntries((Object.keys(groupLabels) as LedgerLine["group"][]).map((g) => [g, total(g)])) as Record<LedgerLine["group"], number>;

  const income = totals.fees + totals.sales + totals.other_in;
  const costs = totals.ore + totals.salaries + totals.wages + totals.expenses + totals.other_out;

  const byCategory = new Map<string, number>();
  for (const e of expenses) byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + Number(e.amount));
  const byPayer = new Map<string, number>();
  for (const l of ledger) if (l.direction === "in" && l.group !== "investor_in" && l.name) byPayer.set(l.name, (byPayer.get(l.name) ?? 0) + l.amount);

  // Wendish stock in the period: what came in and went out, mineral by mineral.
  const stockMoves = (moves.data ?? []) as StockMovement[];
  const flow = new Map<string, { name: string; bought: number; fromSeparation: number; intoSeparation: number; sold: number; adjusted: number }>();
  for (const m of stockMoves) {
    const row = flow.get(m.mineral_id) ?? { name: m.mineral_name, bought: 0, fromSeparation: 0, intoSeparation: 0, sold: 0, adjusted: 0 };
    const kg = Number(m.kg);
    if (m.kind === "bought" || m.kind === "bought_raw_from_customer" || m.kind === "bought_from_customer") row.bought += kg;
    else if (m.kind === "from_separation") row.fromSeparation += kg;
    else if (m.kind === "into_separation") row.intoSeparation += -kg;
    else if (m.kind === "sold") row.sold += -kg;
    else row.adjusted += kg;
    flow.set(m.mineral_id, row);
  }
  const heldRows = (held.data ?? []) as { customer_name: string | null; mineral_name: string; state: string; kg: number }[];

  type Lot = { net_kg: number; status: string; source: string };
  const lotRows = (lots.data ?? []) as Lot[];
  const owedRows = (owed.data ?? []) as { direction: "in" | "out"; balance: number }[];

  return {
    ledger,
    totals,
    income,
    costs,
    /** Money from the business itself, before anything to do with investors. */
    operating: income - costs,
    afterInvestors: income - costs - totals.investor_payout,
    expenseCategories: [...byCategory.entries()].sort((a, b) => b[1] - a[1]),
    topPayers: [...byPayer.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6),
    lots: {
      count: lotRows.length,
      tonnes: lotRows.reduce((sum, l) => sum + Number(l.net_kg), 0) / 1000,
      customer: lotRows.filter((l) => l.source === "customer").length,
      own: lotRows.filter((l) => l.source !== "customer").length,
      done: lotRows.filter((l) => ["separated", "settled", "closed"].includes(l.status)).length,
    },
    stock: (stock.data ?? []) as { mineral_id: string; name: string; on_hand_kg: number }[],
    /** Every stock movement in the period, oldest first. */
    stockMoves,
    stockFlow: [...flow.values()].sort((a, b) => a.name.localeCompare(b.name)),
    customerHeld: {
      kg: heldRows.reduce((sum, h) => sum + Number(h.kg), 0),
      customers: new Set(heldRows.map((h) => h.customer_name)).size,
    },
    owedToWendish: owedRows.filter((o) => o.direction === "in").reduce((sum, o) => sum + Number(o.balance), 0),
    wendishOwes: owedRows.filter((o) => o.direction === "out").reduce((sum, o) => sum + Number(o.balance), 0),
    problem: pay.error ?? null,
  };
}
