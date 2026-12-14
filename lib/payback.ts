import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { loadReport, type LedgerLine } from "@/lib/reports";
import { todayISO } from "@/lib/utils";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type CapitalItem = { id: string; spent_on: string; description: string; amount: number; notes: string | null };

/** Money earned by the business itself. Investor money paid in is funding, not income. */
const IN_GROUPS: LedgerLine["group"][] = ["fees", "sales", "other_in"];
/** Every naira that goes out, except principal handed back to an investor. */
const OUT_GROUPS: LedgerLine["group"][] = ["ore", "salaries", "wages", "expenses", "other_out", "investor_payout"];

export const outLabels: Partial<Record<LedgerLine["group"], string>> = {
  ore: "Goods purchases (with transport and levies)",
  salaries: "Salaries",
  wages: "Daily wages",
  expenses: "Running expenses",
  other_out: "Other payments",
  investor_payout: "Investor payouts",
};
export const inLabels: Partial<Record<LedgerLine["group"], string>> = {
  fees: "Separation fees",
  sales: "Mineral sales",
  other_in: "Other income",
};

export type PaybackPoint = { date: string; spent: number; received: number };
export type PaybackMonth = { month: string; label: string; received: number; spent: number; capital: number };

function monthLabel(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-NG", { month: "short", year: "numeric", timeZone: "UTC" });
}

function addDays(iso: string, n: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export async function loadPayback(supabase: Supabase) {
  const today = todayISO();
  const [settings, capitalRes, rawStock, boughtLots] = await Promise.all([
    supabase.from("settings").select("payback_from").maybeSingle(),
    supabase.from("capital_spend").select("id, spent_on, description, amount, notes").is("voided_at", null).order("spent_on").order("created_at"),
    supabase.from("stock_raw_on_hand").select("mineral_id, kg"),
    supabase.from("lots").select("input_mineral_id, net_kg, goods_price_per_tonne").is("voided_at", null).not("goods_price_per_tonne", "is", null).limit(5000),
  ]);
  if (capitalRes.error) return { ready: false as const };

  const countingFrom = (settings.data as { payback_from: string | null } | null)?.payback_from ?? null;
  const capital = ((capitalRes.data ?? []) as CapitalItem[]).map((c) => ({ ...c, amount: Number(c.amount) }));
  const report = await loadReport(supabase, { key: "custom", label: "Payback", from: countingFrom ?? "2000-01-01", to: today });

  const lines = report.ledger.filter(
    (l) => (l.direction === "in" && IN_GROUPS.includes(l.group)) || (l.direction === "out" && OUT_GROUPS.includes(l.group)),
  );
  const capitalTotal = capital.reduce((sum, c) => sum + c.amount, 0);
  const received = lines.filter((l) => l.direction === "in").reduce((sum, l) => sum + l.amount, 0);
  const spentRunning = lines.filter((l) => l.direction === "out").reduce((sum, l) => sum + l.amount, 0);
  const purchases = lines.filter((l) => l.direction === "out" && l.group === "ore").reduce((sum, l) => sum + l.amount, 0);
  const running = spentRunning - purchases;
  const spent = capitalTotal + spentRunning;
  const gap = spent - received;

  const byGroup = (dir: "in" | "out") => {
    const map = new Map<LedgerLine["group"], number>();
    for (const l of lines) if (l.direction === dir) map.set(l.group, (map.get(l.group) ?? 0) + l.amount);
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  };

  // Day by day running totals, so the chart shows where money in meets total spent.
  const dated = [
    ...capital.map((c) => ({ date: c.spent_on, spent: c.amount, received: 0 })),
    ...lines.map((l) => ({ date: l.date, spent: l.direction === "out" ? l.amount : 0, received: l.direction === "in" ? l.amount : 0 })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const start = countingFrom ?? dated[0]?.date ?? today;
  const first = dated.length && dated[0].date < start ? dated[0].date : start;
  const perDay = new Map<string, { spent: number; received: number }>();
  for (const d of dated) {
    const key = d.date < first ? first : d.date;
    const row = perDay.get(key) ?? { spent: 0, received: 0 };
    row.spent += d.spent;
    row.received += d.received;
    perDay.set(key, row);
  }
  const points: PaybackPoint[] = [];
  let runSpent = 0;
  let runIn = 0;
  let brokeEven: string | null = null;
  // At least a two-week window, so a young business still draws a readable line.
  const last = today;
  const startAt = first > addDays(today, -13) ? addDays(today, -13) : first;
  for (let d = startAt; d <= last; d = addDays(d, 1)) {
    const day = perDay.get(d);
    if (day) {
      runSpent += day.spent;
      runIn += day.received;
    }
    if (!brokeEven && runSpent > 0 && runIn >= runSpent) brokeEven = d;
    points.push({ date: d, spent: runSpent, received: runIn });
  }

  // Month by month money in and out.
  const monthsMap = new Map<string, PaybackMonth>();
  const touch = (month: string) => {
    const row = monthsMap.get(month) ?? { month, label: monthLabel(month), received: 0, spent: 0, capital: 0 };
    monthsMap.set(month, row);
    return row;
  };
  for (const c of capital) touch(c.spent_on.slice(0, 7)).capital += c.amount;
  for (const l of lines) {
    const row = touch(l.date.slice(0, 7));
    if (l.direction === "in") row.received += l.amount;
    else row.spent += l.amount;
  }
  touch(today.slice(0, 7));
  const months = [...monthsMap.values()].sort((a, b) => a.month.localeCompare(b.month));

  // Pace: average of money in minus running costs over the full months so far (or this month if it's the only one).
  const thisMonth = today.slice(0, 7);
  const full = months.filter((m) => m.month < thisMonth);
  const basis = full.length ? full.slice(-3) : months.slice(-1);
  const pace = basis.reduce((sum, m) => sum + (m.received - m.spent), 0) / Math.max(basis.length, 1);
  let paybackMonth: string | null = null;
  if (gap > 0 && pace > 0) {
    const monthsToGo = Math.ceil(gap / pace);
    if (monthsToGo <= 240) {
      const [y, m] = thisMonth.split("-").map(Number);
      const target = new Date(Date.UTC(y, m - 1 + monthsToGo, 1));
      paybackMonth = target.toLocaleDateString("en-NG", { month: "long", year: "numeric", timeZone: "UTC" });
    }
  }

  // Goods still as bought, valued at what Wendish paid for that mineral on average.
  const priceBy = new Map<string, { kg: number; cost: number }>();
  for (const l of (boughtLots.data ?? []) as { input_mineral_id: string; net_kg: number; goods_price_per_tonne: number }[]) {
    const row = priceBy.get(l.input_mineral_id) ?? { kg: 0, cost: 0 };
    row.kg += Number(l.net_kg);
    row.cost += (Number(l.net_kg) / 1000) * Number(l.goods_price_per_tonne);
    priceBy.set(l.input_mineral_id, row);
  }
  let stockAtCost = 0;
  for (const r of (rawStock.data ?? []) as { mineral_id: string; kg: number }[]) {
    const p = priceBy.get(r.mineral_id);
    if (p && p.kg > 0) stockAtCost += (Number(r.kg) / p.kg) * p.cost;
  }

  return {
    ready: true as const,
    countingFrom,
    capital,
    capitalTotal,
    spentRunning,
    purchases,
    running,
    spent,
    received,
    gap,
    pct: spent > 0 ? (received / spent) * 100 : 0,
    inBy: byGroup("in"),
    outBy: byGroup("out"),
    points,
    brokeEven,
    months,
    pace,
    paybackMonth,
    stockAtCost: Math.round(stockAtCost),
    thisMonth: months.find((m) => m.month === thisMonth) ?? { month: thisMonth, label: monthLabel(thisMonth), received: 0, spent: 0, capital: 0 },
  };
}

export type Payback = Extract<Awaited<ReturnType<typeof loadPayback>>, { ready: true }>;
