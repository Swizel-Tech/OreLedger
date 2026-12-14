import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Award,
  Boxes,
  CircleDashed,
  Factory,
  Flame,
  Handshake,
  Lock,
  Plus,
  ShoppingCart,
  Truck,
  Wallet,
  Warehouse,
  XCircle,
} from "lucide-react";
import { Badge, Card, LinkButton, StatCard } from "@/components/ui";
import { appConfig } from "@/config/app";
import { canUse, getAccess } from "@/lib/access";
import { loadPayback } from "@/lib/payback";
import { loadReport, resolvePeriod } from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";
import { goodsHref, movementLabels, statusLabels, statusTone, type LotSettlement, type LotSource, type LotStatus, type StockMovement } from "@/lib/types";
import { cn, formatDate, formatMoney, formatTime, todayISO, tonnesNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

type SetupCheck = { label: string; state: "ok" | "todo" | "fail"; detail: string; href?: string };
type LotRow = {
  id: string;
  lot_no: string;
  arrival_date: string;
  arrival_time: string | null;
  net_kg: number;
  status: LotStatus;
  source: LotSource;
  settlement: LotSettlement | null;
  supplier_id: string | null;
  collected_at: string | null;
  created_at: string;
  separated_on: string | null;
  separated_at: string | null;
  customer: { name: string } | null;
  mineral: { name: string } | null;
};
type StockRow = { mineral_id: string; name: string; on_hand_kg: number };

function greeting() {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: appConfig.timeZone }).format(new Date()),
  );
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

/** Where a delivery's goods are now, in plain words. */
function whereNow(l: LotRow): { text: string; step: number } {
  const own = l.source === "own_purchase";
  if (own) {
    if (l.status === "received") return { text: "In Wendish stock, as bought", step: 1 };
    if (l.status === "processing") return { text: "Being separated", step: 2 };
    return { text: "Separated into Wendish stock", step: 3 };
  }
  if (l.settlement === "raw_buyout") return { text: "Bought raw by Wendish, in Wendish stock", step: 3 };
  if (l.status === "received") return { text: "In the shed, waiting for separation", step: 1 };
  if (l.status === "processing") return { text: "Being separated", step: 2 };
  if (l.status === "separated") return { text: "Separated, waiting to be settled", step: 2 };
  if (l.collected_at) return { text: "Settled and collected by the customer", step: 3 };
  if (l.settlement === "company_buyout") return { text: "Settled; Wendish bought what it chose", step: 3 };
  return { text: "Settled; customer's goods still in the shed", step: 3 };
}

const summarise = (rows: LotRow[]) => ({ count: rows.length, kg: rows.reduce((sum, l) => sum + Number(l.net_kg), 0) });

/** One stock movement as a short sentence: "Bought from Jos Minerals", "Sold to Kano Metals". */
type Move = {
  key: string;
  date: string;
  at: string;
  mineral: string;
  text: string;
  ref: string | null;
  kg: number;
  tone: "in" | "out" | "customer";
  href: string | null;
};

// One timeline for everything that moves: Wendish stock in and out, plus customers'
// goods arriving at the shed, being separated and being collected.
function goodsMoves(stock: StockMovement[], customerLots: LotRow[]): Move[] {
  const out: Move[] = stock.map((m, i) => ({
    key: `s-${m.kind}-${m.lot_id ?? m.sale_id ?? ""}-${m.mineral_id}-${i}`,
    date: m.moved_on,
    at: m.moved_at ?? "",
    mineral: m.mineral_name ?? "Goods",
    text: moveText(m),
    ref: m.lot_no ?? m.sale_no ?? null,
    kg: Number(m.kg),
    tone: Number(m.kg) > 0 ? "in" : "out",
    href: m.lot_id ? goodsHref({ id: m.lot_id, source: m.own_goods ? "own_purchase" : "customer" }) : m.sale_id ? "/sales" : null,
  }));
  for (const l of customerLots.slice(0, 40)) {
    const who = l.customer?.name ?? "a customer";
    const mineral = l.mineral?.name ?? "Goods";
    const href = goodsHref(l);
    out.push({ key: `r-${l.id}`, date: l.arrival_date, at: l.created_at, mineral, text: `Received from ${who}, into the shed`, ref: l.lot_no, kg: Number(l.net_kg), tone: "customer", href });
    if (l.separated_on && l.settlement !== "raw_buyout") {
      out.push({ key: `p-${l.id}`, date: l.separated_on, at: l.separated_at ?? "", mineral, text: `Separated for ${who}`, ref: l.lot_no, kg: Number(l.net_kg), tone: "customer", href });
    }
    if (l.collected_at) {
      out.push({ key: `c-${l.id}`, date: l.collected_at.slice(0, 10), at: l.collected_at, mineral, text: `Collected by ${who}, left the shed`, ref: l.lot_no, kg: Number(l.net_kg), tone: "out", href });
    }
  }
  out.sort((a, b) => (a.date === b.date ? (b.at > a.at ? 1 : b.at < a.at ? -1 : 0) : a.date < b.date ? 1 : -1));
  return out.slice(0, 8);
}

function moveText(m: StockMovement) {
  const who = m.party_name;
  switch (m.kind) {
    case "bought":
      return who ? `Bought from ${who}` : "Bought by Wendish";
    case "bought_raw_from_customer":
      return who ? `Bought raw from ${who}` : "Bought raw from a customer";
    case "bought_from_customer":
      return who ? `Bought from ${who} after separation` : "Bought from a customer";
    case "sold":
      return who ? `Sold to ${who}` : "Sold";
    case "adjusted":
      return m.note ? `Adjusted: ${m.note}` : "Adjusted";
    default:
      return movementLabels[m.kind];
  }
}

async function load() {
  const supabase = await createClient();
  const access = await getAccess();
  const today = todayISO();
  const monthStart = `${today.slice(0, 7)}-01`;
  const seesMoney = canUse(access, "reports");

  const [settings, member, lots, stock, raw, held, moves, soldMoves, checks, invoices, purchases, report, payback] = await Promise.all([
    supabase.from("settings").select("*").maybeSingle(),
    supabase.rpc("is_app_user"),
    supabase
      .from("lots")
      .select(
        "id, lot_no, arrival_date, arrival_time, net_kg, status, source, settlement, supplier_id, collected_at, created_at, separated_on, separated_at, customer:parties!lots_customer_id_fkey(name), mineral:minerals(name)",
      )
      .neq("status", "void")
      .order("arrival_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase.from("stock_on_hand").select("*"),
    supabase.from("stock_raw_on_hand").select("mineral_id, kg"),
    supabase.from("customer_stock").select("customer_id, customer_name, kg"),
    supabase.from("stock_movements").select("*").order("moved_on", { ascending: false }).order("moved_at", { ascending: false }).limit(10),
    supabase.from("stock_movements").select("kg, kind, moved_on").eq("kind", "sold").gte("moved_on", monthStart),
    supabase.from("lot_weight_check").select("lot_no, flagged").not("flagged", "is", null).order("lot_no", { ascending: false }).limit(200),
    supabase.from("invoice_summary").select("direction, balance").is("voided_at", null).gt("balance", 0.004),
    supabase.from("purchase_summary").select("balance").is("voided_at", null).gt("balance", 0.004),
    seesMoney ? loadReport(supabase, resolvePeriod({ period: "month" })).catch(() => null) : Promise.resolve(null),
    seesMoney ? loadPayback(supabase).catch(() => null) : Promise.resolve(null),
  ]);

  const unpaid = (invoices.data ?? []) as { direction: "in" | "out"; balance: number }[];
  const owedIn = unpaid.filter((i) => i.direction === "in").reduce((sum, i) => sum + Number(i.balance), 0);
  const owedOut =
    unpaid.filter((i) => i.direction === "out").reduce((sum, i) => sum + Number(i.balance), 0) +
    ((purchases.data ?? []) as { balance: number }[]).reduce((sum, p) => sum + Number(p.balance), 0);

  const tablesOk = !settings.error;
  const isMember = member.data === true;
  const s = settings.data ?? {};
  const setup: SetupCheck[] = [
    {
      label: "Database tables",
      state: tablesOk ? "ok" : "fail",
      detail: tablesOk ? "The database is installed." : "Run the files in supabase/migrations/ in the Supabase SQL editor, in order.",
    },
    {
      label: "Access granted",
      state: !tablesOk ? "todo" : isMember ? "ok" : "fail",
      detail: isMember ? "This account is on the access list." : "Add this user to the app_users table (see README). Until then every record is hidden.",
    },
    {
      label: "Business details for invoices",
      state: s.rc_number && s.account_number ? "ok" : "todo",
      detail: "Add the RC number and bank details so they print on invoices.",
      href: "/settings",
    },
  ];

  const all = (lots.data ?? []) as unknown as LotRow[];
  const customerLots = all.filter((l) => l.source === "customer");
  const open = customerLots.filter((l) => ["received", "processing", "separated"].includes(l.status));
  const todays = all.filter((l) => l.arrival_date === today);
  const monthKg = all.filter((l) => l.arrival_date >= monthStart).reduce((sum, l) => sum + Number(l.net_kg), 0);

  // The latest of each kind, so purchases never get pushed off by a busy week of deliveries.
  const recentCustomer = customerLots.slice(0, 4);
  const recentOwn = all.filter((l) => l.source !== "customer").slice(0, 4);
  const supplierIds = [...new Set(recentOwn.map((l) => l.supplier_id).filter(Boolean))] as string[];
  const suppliers = new Map<string, string>();
  if (supplierIds.length) {
    const { data } = await supabase.from("parties").select("id, name").in("id", supplierIds);
    for (const p of (data ?? []) as { id: string; name: string }[]) suppliers.set(p.id, p.name);
  }

  const stockRows = ((stock.data ?? []) as StockRow[]).map((r) => ({ ...r, on_hand_kg: Number(r.on_hand_kg) })).filter((r) => r.on_hand_kg > 0.0005);
  stockRows.sort((a, b) => b.on_hand_kg - a.on_hand_kg);
  const rawBy = new Map<string, number>();
  for (const r of (raw.data ?? []) as { mineral_id: string; kg: number }[]) rawBy.set(r.mineral_id, (rawBy.get(r.mineral_id) ?? 0) + Number(r.kg));
  const heldRows = (held.data ?? []) as { customer_id: string | null; customer_name: string | null; kg: number }[];

  const checked = (checks.data ?? []) as { lot_no: string; flagged: boolean }[];
  let streak = 0;
  for (const c of checked) {
    if (c.flagged) break;
    streak += 1;
  }

  return {
    setup,
    seesMoney,
    recentCustomer,
    recentOwn,
    suppliers,
    openCount: open.length,
    openKg: open.reduce((sum, l) => sum + Number(l.net_kg), 0),
    todayCount: todays.length,
    todayKg: todays.reduce((sum, l) => sum + Number(l.net_kg), 0),
    monthKg,
    totalKg: all.reduce((sum, l) => sum + Number(l.net_kg), 0),
    totalLots: all.length,
    stockRows,
    stockKg: stockRows.reduce((sum, r) => sum + r.on_hand_kg, 0),
    rawKg: stockRows.reduce((sum, r) => sum + Math.min(rawBy.get(r.mineral_id) ?? 0, r.on_hand_kg), 0),
    rawBy,
    heldKg: heldRows.reduce((sum, h) => sum + Number(h.kg), 0),
    heldCustomers: new Set(heldRows.map((h) => h.customer_id ?? h.customer_name)).size,
    stockReady: !held.error && !moves.error,
    moves: goodsMoves((moves.data ?? []) as StockMovement[], customerLots),
    soldKg: ((soldMoves.data ?? []) as { kg: number; kind: string; moved_on: string }[])
      .filter((m) => m.kind === "sold" && m.moved_on >= monthStart)
      .reduce((sum, m) => sum + Math.abs(Number(m.kg)), 0),
    monthCustomer: summarise(all.filter((l) => l.arrival_date >= monthStart && l.source === "customer")),
    monthOwn: summarise(all.filter((l) => l.arrival_date >= monthStart && l.source !== "customer")),
    flagged: checked.filter((c) => c.flagged).length,
    streak,
    owedIn,
    owedOut,
    moneyReady: !invoices.error,
    report,
    payback: payback && payback.ready ? payback : null,
    target: Number(s.monthly_target_tonnes ?? 0),
    monthName: new Intl.DateTimeFormat(appConfig.locale, { month: "long", timeZone: appConfig.timeZone }).format(new Date()),
    daysLeft: daysLeftInMonth(),
  };
}

/** A truck standing on a weighbridge: fills the lots panel while it is empty. */
function WeighbridgeArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 120" className={className} role="img" aria-label="A truck on a weighbridge">
      <rect x="20" y="92" width="280" height="10" rx="5" fill="var(--line)" />
      <rect x="60" y="84" width="200" height="8" rx="3" fill="var(--brand)" opacity=".85" />
      <rect x="92" y="102" width="12" height="10" fill="var(--line)" />
      <rect x="216" y="102" width="12" height="10" fill="var(--line)" />
      <path d="M96 76V44h88l10 32z" fill="var(--accent)" />
      <path d="M104 44c10-16 28-20 40-12s26 4 34 12z" fill="var(--copper)" opacity=".9" />
      <path d="M194 76V52h30l18 14v10z" fill="var(--slate)" />
      <path d="M204 58h18l10 8h-28z" fill="var(--surface)" opacity=".85" />
      <circle cx="122" cy="80" r="9" fill="var(--ink)" />
      <circle cx="122" cy="80" r="3.5" fill="var(--surface)" />
      <circle cx="166" cy="80" r="9" fill="var(--ink)" />
      <circle cx="166" cy="80" r="3.5" fill="var(--surface)" />
      <circle cx="222" cy="80" r="9" fill="var(--ink)" />
      <circle cx="222" cy="80" r="3.5" fill="var(--surface)" />
      <rect x="268" y="34" width="34" height="24" rx="5" fill="var(--side)" />
      <rect x="283" y="58" width="4" height="34" fill="var(--side)" />
      <text x="285" y="50" textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--highlight)" fontFamily="var(--font-display)">
        0.00
      </text>
    </svg>
  );
}

/** Days left in this month in the shed's time zone, counting today. */
function daysLeftInMonth() {
  const [y, m, day] = todayISO().split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate() - day + 1;
}

/** The month's progress as a small ring: sky blue on the way, green once the target is met. */
function TargetRing({ pct, met, size = 112 }: { pct: number; met: boolean; size?: number }) {
  const stroke = Math.round(size / 10);
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const shown = Math.min(Math.max(pct, 0), 100);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={met ? "Monthly target met" : `${Math.round(pct)}% of the monthly target`}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id="target-arc" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={met ? "#34d399" : "#5cb8ff"} />
            <stop offset="100%" stopColor={met ? "#01be64" : "#1d8fe0"} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth={stroke} />
        <circle
          className="ring-arc"
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="url(#target-arc)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - shown / 100)}
          style={{ "--ring-length": length } as React.CSSProperties}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <p className={cn("font-display tabular font-semibold leading-none", size < 100 ? "text-lg" : pct >= 1000 ? "text-xl" : "text-2xl", met && "text-ok")}>
            {pct >= 1000 ? `${Math.round(pct / 100)}×` : `${Math.round(pct)}%`}
          </p>
          <p className={cn("text-muted", size < 100 ? "mt-0.5 text-[10px]" : "mt-1 text-[11px]")}>{met ? "target met" : "of target"}</p>
        </div>
      </div>
    </div>
  );
}

/** Three dots for a delivery's journey: arrived, separated, done. */
function Journey({ step }: { step: number }) {
  return (
    <span className="flex items-center gap-1" aria-hidden="true">
      {[1, 2, 3].map((n) => (
        <span key={n} className={cn("h-1.5 rounded-full", n <= step ? "w-5 bg-brand" : "w-3 bg-line")} />
      ))}
    </span>
  );
}

const stateIcon = {
  ok: null,
  todo: <CircleDashed className="size-5 text-warn" aria-label="To do" />,
  fail: <XCircle className="size-5 text-danger" aria-label="Needs attention" />,
};

const fmtT = (kg: number) => tonnesNumber(kg);

export default async function DashboardPage() {
  const d = await load();
  const todo = d.setup.filter((c) => c.state !== "ok");
  const monthTonnes = d.monthKg / 1000;
  const pct = d.target > 0 ? (monthTonnes / d.target) * 100 : 0;
  const toGo = Math.max(d.target - monthTonnes, 0);
  const met = d.target > 0 && monthTonnes >= d.target;
  const fmt = (n: number) => n.toLocaleString("en-NG", { maximumFractionDigits: 2 });
  const maxStock = Math.max(...d.stockRows.map((r) => r.on_hand_kg), 1);
  const shownStock = d.stockRows.slice(0, 6);
  const r = d.report;

  const milestones = [
    { label: "First delivery", detail: "Record one truckload", earned: d.totalLots >= 1 },
    { label: "Ten deliveries", detail: "10 truckloads through the shed", earned: d.totalLots >= 10 },
    { label: "100 tonnes", detail: "Total weighed in", earned: d.totalKg >= 100_000 },
    { label: "Clean five", detail: "5 deliveries in a row within tolerance", earned: d.streak >= 5 },
    { label: "500 tonnes", detail: "Total weighed in", earned: d.totalKg >= 500_000 },
    { label: "Target met", detail: `Hit the ${d.monthName} target`, earned: met },
  ];
  const earned = milestones.filter((m) => m.earned).length;

  return (
    <>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[2rem] font-semibold leading-tight sm:text-4xl">{greeting()}</h1>
          <p className="mt-1.5 text-[15px] text-muted">
            {d.todayCount === 0
              ? "No goods weighed in yet today."
              : `${d.todayCount} ${d.todayCount === 1 ? "load" : "loads"} weighed in today, ${fmtT(d.todayKg)} tonnes.`}{" "}
            {d.openCount > 0 && `${d.openCount} customer ${d.openCount === 1 ? "delivery is" : "deliveries are"} still open.`}
          </p>
        </div>
        <div className="hidden flex-wrap gap-2 sm:flex">
          <LinkButton href="/purchases/new" variant="secondary">
            <ShoppingCart className="size-4" aria-hidden="true" /> New purchase
          </LinkButton>
          <LinkButton href="/sales/new" variant="secondary">
            <Handshake className="size-4" aria-hidden="true" /> New sale
          </LinkButton>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Stock at a glance. Compact while stock is small; each mineral adds a row, so it grows as separation fills it. */}
        <section className="side-glass relative overflow-hidden rounded-3xl border border-white/10 p-5 text-side-ink shadow-xl shadow-brand/25 sm:p-6 lg:col-span-2">
          <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-24 size-64 rounded-full bg-leaf/20 blur-3xl" />
          <div className="relative grid items-start gap-5 sm:grid-cols-[minmax(0,13rem)_1fr] sm:gap-8">
            <div>
              <p className="flex items-center gap-2 text-sm font-medium text-side-muted">
                <Boxes className="size-4" aria-hidden="true" /> Wendish stock now
              </p>
              <p className="mt-2 flex items-baseline gap-1.5">
                <span className="font-display tabular text-[2.75rem] font-semibold leading-none tracking-tight text-white">{fmtT(d.stockKg)}</span>
                <span className="text-base font-medium text-highlight">tonnes</span>
              </p>
              <p className="mt-1.5 text-xs text-side-muted">
                {d.stockRows.length === 0
                  ? "Nothing in stock yet."
                  : d.rawKg > 0.0005
                    ? `${fmtT(d.stockKg - d.rawKg)} t ready to sell, ${fmtT(d.rawKg)} t not yet separated`
                    : `${d.stockRows.length} ${d.stockRows.length === 1 ? "mineral" : "minerals"}, all ready to sell`}
              </p>
              <Link href="/stock" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-highlight hover:underline">
                Open stock <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="min-w-0">
              {shownStock.length > 0 ? (
                <ul className={cn("grid gap-3", shownStock.length > 3 && "xl:grid-cols-2 xl:gap-x-6")}>
                  {shownStock.map((row) => {
                    const rawPart = Math.min(d.rawBy.get(row.mineral_id) ?? 0, row.on_hand_kg);
                    return (
                      <li key={row.mineral_id}>
                        <Link href={`/stock?mineral=${row.mineral_id}`} className="group block">
                          <span className="flex items-baseline justify-between gap-3 text-sm">
                            <span className="truncate font-medium text-white group-hover:underline">{row.name}</span>
                            <span className="font-display tabular shrink-0 font-semibold text-white">{fmtT(row.on_hand_kg)} t</span>
                          </span>
                          <span className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-white/10">
                            <span className="h-full bg-gradient-to-r from-highlight to-leaf" style={{ width: `${((row.on_hand_kg - rawPart) / maxStock) * 100}%` }} />
                            <span className="h-full bg-highlight/45" style={{ width: `${(rawPart / maxStock) * 100}%` }} />
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <LinkButton href="/purchases/new">
                  <Plus className="size-4" aria-hidden="true" /> Record a purchase
                </LinkButton>
              )}
              {d.stockRows.length > shownStock.length && (
                <p className="mt-2 text-xs text-side-muted">and {d.stockRows.length - shownStock.length} more in Stock</p>
              )}
              {d.rawKg > 0.0005 && (
                <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-side-muted">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-4 rounded-full bg-gradient-to-r from-highlight to-leaf" /> Ready to sell
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-4 rounded-full bg-highlight/45" /> Not yet separated
                  </span>
                </p>
              )}

              <Link
                href="/stock?tab=customers"
                className="mt-4 flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 transition hover:bg-white/10"
              >
                <Warehouse className="size-4 shrink-0 text-highlight" aria-hidden="true" />
                <span className="min-w-0 flex-1 text-sm text-white sm:truncate">
                  Customers&apos; goods in the shed
                  <span className="text-side-muted">
                    {!d.stockReady
                      ? " · needs the latest database update"
                      : d.heldKg > 0.0005
                        ? ` · ${d.heldCustomers} ${d.heldCustomers === 1 ? "customer" : "customers"}`
                        : " · none right now"}
                  </span>
                </span>
                <span className="font-display tabular shrink-0 font-semibold text-white">{fmtT(d.heldKg)} t</span>
              </Link>
            </div>
          </div>
        </section>

        {/* The month's tonnage against the target. */}
        <section className="relative flex flex-col overflow-hidden rounded-3xl border border-line bg-surface p-5 shadow-card sm:p-6">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-muted">Weighed in this {d.monthName}</p>
              <p className="mt-2 flex items-baseline gap-1.5">
                <span className="font-display tabular text-4xl font-semibold leading-none">{fmtT(d.monthKg)}</span>
                <span className="text-sm font-medium text-muted">tonnes</span>
              </p>
              <p className="mt-1.5 text-xs text-muted">
                {d.target > 0 ? (
                  met ? (
                    <span className="font-medium text-ok">{fmt(monthTonnes - d.target)} t over the {fmt(d.target)} t target</span>
                  ) : (
                    <>
                      {fmt(toGo)} t to go of {fmt(d.target)} t, {d.daysLeft} {d.daysLeft === 1 ? "day" : "days"} left
                    </>
                  )
                ) : (
                  <Link href="/settings" className="font-medium text-brand hover:underline">
                    Set a monthly target
                  </Link>
                )}
              </p>
            </div>
            {d.target > 0 && <TargetRing pct={pct} met={met} size={84} />}
          </div>
          <ul className="mt-4 grid gap-2">
            {[
              { icon: Factory, label: "From customers", v: d.monthCustomer, href: "/lots", tone: "bg-slate/12 text-slate" },
              { icon: ShoppingCart, label: "Bought by Wendish", v: d.monthOwn, href: "/purchases", tone: "bg-leaf/12 text-ok" },
            ].map((t) => (
              <li key={t.label}>
                <Link href={t.href} className="flex items-center gap-2.5 rounded-xl bg-surface-2 px-3 py-2 transition hover:bg-brand/8">
                  <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg", t.tone)}>
                    <t.icon className="size-3.5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {t.label}
                    <span className="text-muted">
                      {" "}
                      · {t.v.count} {t.v.count === 1 ? "load" : "loads"}
                    </span>
                  </span>
                  <span className="font-display tabular shrink-0 text-sm font-semibold">{fmtT(t.v.kg)} t</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={Truck}
          tone="slate"
          label="Customer goods in process"
          value={String(d.openCount)}
          unit={d.openCount === 1 ? "delivery" : "deliveries"}
          hint={d.openCount ? `${fmtT(d.openKg)} t received, in separation or awaiting settlement` : "Nothing waiting on the shed"}
          href="/lots"
        />
        <StatCard
          icon={Handshake}
          tone="ok"
          label={`Sold in ${d.monthName}`}
          value={fmtT(d.soldKg)}
          unit="tonnes"
          hint={r ? `${formatMoney(r.totals.sales)} received from sales` : "From Wendish stock"}
          href="/sales"
        />
        <StatCard
          icon={Wallet}
          tone="plum"
          label="Owed to Wendish"
          value={d.moneyReady ? formatMoney(d.owedIn) : "—"}
          hint={d.moneyReady ? `Wendish owes ${formatMoney(d.owedOut)}` : "Needs the money database update"}
          href="/invoices"
        />
        <StatCard
          icon={AlertTriangle}
          tone={d.flagged ? "danger" : "ok"}
          label="Weight check"
          value={d.flagged ? String(d.flagged) : "Clean"}
          unit={d.flagged ? (d.flagged === 1 ? "flag" : "flags") : undefined}
          hint={d.flagged ? "Deliveries with weight unaccounted for" : d.streak ? `${d.streak} separated in a row added up` : "Every separated delivery adds up"}
          href="/lots?show=all"
        />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card
          title="Latest goods"
          description="The newest customer deliveries and Wendish purchases"
          className="lg:col-span-2"
        >
          {d.recentCustomer.length === 0 && d.recentOwn.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-10 text-center">
              <WeighbridgeArt className="w-full max-w-sm" />
              <p className="font-display mt-5 text-xl font-semibold">The scale is clear</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-muted">Each load shows here with what it is, whose it is and where it has got to.</p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                <LinkButton href="/lots/new">
                  <Plus className="size-4" aria-hidden="true" /> Receive a customer&apos;s goods
                </LinkButton>
                <LinkButton href="/purchases/new" variant="secondary">
                  <ShoppingCart className="size-4" aria-hidden="true" /> Record a purchase
                </LinkButton>
              </div>
            </div>
          ) : (
            <div>
              <GoodsGroup
                title="From customers"
                href="/lots"
                empty="No customer goods yet."
                addHref="/lots/new"
                addLabel="Receive goods"
                rows={d.recentCustomer}
                suppliers={d.suppliers}
              />
              <GoodsGroup
                title="Wendish purchases"
                href="/purchases"
                empty="No purchases yet."
                addHref="/purchases/new"
                addLabel="Record a purchase"
                rows={d.recentOwn}
                suppliers={d.suppliers}
              />
            </div>
          )}
        </Card>

        <Card
          title="Goods movement"
          description="Where goods have gone: in, through the shed, and out"
          actions={
            <Link href="/stock" className="whitespace-nowrap text-sm font-medium text-brand hover:underline">
              Track all
            </Link>
          }
        >
          {!d.stockReady ? (
            <p className="px-5 py-6 text-sm text-warn">Needs the latest database update.</p>
          ) : d.moves.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-muted">Deliveries, purchases, separation, collections and sales show here as they happen.</p>
          ) : (
            <ul className="divide-y divide-line">
              {d.moves.map((m) => {
                const icon =
                  m.tone === "in" ? (
                    <ArrowDownLeft className="size-4" aria-hidden="true" />
                  ) : m.tone === "out" ? (
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  ) : (
                    <Factory className="size-4" aria-hidden="true" />
                  );
                const body = (
                  <>
                    <span
                      className={cn(
                        "mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg",
                        m.tone === "in" ? "bg-ok/10 text-ok" : m.tone === "out" ? "bg-danger/10 text-danger" : "bg-slate/12 text-slate",
                      )}
                    >
                      {icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{m.mineral}</span>
                      <span className="block text-xs text-muted">{m.text}</span>
                      <span className="block text-xs text-muted">
                        {formatDate(m.date)}
                        {m.ref ? ` · ${m.ref}` : ""}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "font-display tabular shrink-0 whitespace-nowrap text-sm font-semibold",
                        m.tone === "in" ? "text-ok" : m.tone === "out" ? "text-danger" : "text-ink/80",
                      )}
                    >
                      {m.tone === "in" ? "+" : m.tone === "out" && m.kg < 0 ? "−" : ""}
                      {fmtT(Math.abs(m.kg))} t
                    </span>
                  </>
                );
                return (
                  <li key={m.key}>
                    {m.href ? (
                      <Link href={m.href} className="flex items-start gap-3 px-4 py-3 transition hover:bg-surface-2 sm:px-5">
                        {body}
                      </Link>
                    ) : (
                      <div className="flex items-start gap-3 px-4 py-3 sm:px-5">{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        {r ? (
          <Card
            title="Payback"
            description="Capital and everything spent since, against money coming in"
            className="lg:col-span-2"
            actions={
              <Link href="/payback" className="whitespace-nowrap text-sm font-medium text-brand hover:underline">
                Track it
              </Link>
            }
          >
            {d.payback ? (
              <div className="p-5">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-xs text-muted">{d.payback.gap > 0 ? "Still to recover" : "In profit by"}</p>
                    <p className={cn("font-display tabular mt-1 text-3xl font-semibold leading-none", d.payback.gap > 0 ? "text-ink" : "text-ok")}>
                      {formatMoney(Math.abs(d.payback.gap))}
                    </p>
                  </div>
                  <p className="text-sm text-muted">
                    {d.payback.gap > 0
                      ? d.payback.paybackMonth
                        ? `Back by ${d.payback.paybackMonth} at this pace`
                        : `${d.payback.pct.toLocaleString("en-NG", { maximumFractionDigits: 1 })}% back so far`
                      : "Capital fully recovered"}
                  </p>
                </div>
                <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-surface-2" role="img" aria-label={`${Math.round(d.payback.pct)}% recovered`}>
                  <span
                    className="h-full rounded-full bg-gradient-to-r from-highlight to-leaf"
                    style={{ width: `${Math.max(Math.min(d.payback.pct, 100), d.payback.received > 0 ? 1 : 0)}%` }}
                  />
                </div>
                <dl className="mt-4 grid gap-3 sm:grid-cols-3">
                  {[
                    {
                      label: "CapEx",
                      value: d.payback.capitalTotal,
                      hint: `${formatMoney(Math.min(Math.max(d.payback.received - d.payback.spentRunning, 0), d.payback.capitalTotal))} recovered so far`,
                    },
                    {
                      label: "Expenditure since",
                      value: d.payback.spentRunning,
                      hint: "Goods purchases and running costs",
                    },
                    { label: "Money in so far", value: d.payback.received, hint: `This ${d.monthName}: ${formatMoney(d.payback.thisMonth.received)}` },
                  ].map((t) => (
                    <div key={t.label} className="rounded-2xl border border-line bg-surface-2 px-4 py-3">
                      <dt className="text-xs text-muted">{t.label}</dt>
                      <dd className="font-display tabular mt-1 text-xl font-semibold leading-none">{formatMoney(t.value)}</dd>
                      <dd className="mt-1.5 truncate text-xs text-muted">{t.hint}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : (
              <p className="px-5 py-6 text-sm text-warn">Payback needs the latest database update (20261214000000_payback.sql).</p>
            )}
            <div className="border-t border-line px-5 py-4">
              <p className="text-xs font-medium text-muted">Who paid Wendish the most this month</p>
              {r.topPayers.length === 0 ? (
                <p className="mt-2 text-sm text-muted">No money received yet this month.</p>
              ) : (
                <ol className="mt-2 grid gap-2 sm:grid-cols-2">
                  {r.topPayers.slice(0, 4).map(([name, amount], i) => (
                    <li key={name} className="flex items-center gap-3 rounded-xl bg-surface-2 px-3 py-2 text-sm">
                      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand/12 text-xs font-semibold text-brand">{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
                      <span className="tabular shrink-0 font-semibold">{formatMoney(amount)}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </Card>
        ) : null}

        <Card title="Milestones" description={`${earned} of ${milestones.length} reached`} className={r ? undefined : "lg:col-span-3"}>
          <ul className={cn("grid grid-cols-2 gap-3 p-5", !r && "sm:grid-cols-3 lg:grid-cols-6")}>
            {milestones.map((m) => (
              <li key={m.label} className={cn("rounded-xl border p-3", m.earned ? "border-accent/50 bg-accent/10" : "border-dashed border-line")}>
                <span className={cn("grid size-8 place-items-center rounded-full", m.earned ? "bg-accent text-white" : "bg-muted/10 text-muted")}>
                  {m.earned ? <Award className="size-4" aria-hidden="true" /> : <Lock className="size-3.5" aria-hidden="true" />}
                </span>
                <p className={cn("mt-2 text-sm font-semibold", !m.earned && "text-muted")}>{m.label}</p>
                <p className="text-xs text-muted">{m.detail}</p>
              </li>
            ))}
          </ul>
          {d.streak > 0 && (
            <p className="flex items-center gap-2 border-t border-line px-5 py-3 text-sm text-muted">
              <Flame className="size-4 text-copper" aria-hidden="true" />
              Clean weight streak: <span className="font-semibold text-ink">{d.streak}</span>
            </p>
          )}
        </Card>
      </div>

      {/* Only what is still outstanding is shown, and it disappears once done. */}
      {todo.length > 0 && (
        <ul className="mt-5 flex flex-col gap-2">
          {todo.map((c) => (
            <li key={c.label} className="flex flex-wrap items-center gap-3 rounded-2xl border border-accent/40 bg-accent/10 px-4 py-3">
              {stateIcon[c.state]}
              <p className="min-w-0 flex-1 text-sm">
                <span className="font-semibold">{c.label}.</span> <span className="text-muted">{c.detail}</span>
              </p>
              {c.href && (
                <Link href={c.href} className="rounded-full bg-brand px-3.5 py-1.5 text-sm font-medium text-brand-ink hover:bg-brand-strong">
                  Open
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function GoodsGroup({
  title,
  href,
  empty,
  addHref,
  addLabel,
  rows,
  suppliers,
}: {
  title: string;
  href: string;
  empty: string;
  addHref: string;
  addLabel: string;
  rows: LotRow[];
  suppliers: Map<string, string>;
}) {
  return (
    <section className="border-t border-line first:border-t-0">
      <div className="flex items-center justify-between gap-3 bg-surface-2/60 px-4 py-2 sm:px-5">
        <h3 className="text-sm font-semibold text-ink/80">{title}</h3>
        <Link href={href} className="text-sm font-medium text-brand hover:underline">
          See all
        </Link>
      </div>
      {rows.length === 0 ? (
        <p className="px-4 py-4 text-sm text-muted sm:px-5">
          {empty}{" "}
          <Link href={addHref} className="font-medium text-brand hover:underline">
            {addLabel}
          </Link>
        </p>
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((l) => {
            const own = l.source === "own_purchase";
            const who = own ? (l.supplier_id ? suppliers.get(l.supplier_id) : null) : l.customer?.name;
            const now = whereNow(l);
            return (
              <li key={l.id}>
                <Link href={goodsHref(l)} className="flex items-start gap-3 px-4 py-3.5 transition hover:bg-surface-2 sm:items-center sm:gap-4 sm:px-5">
                  <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", own ? "bg-leaf/12 text-ok" : "bg-slate/12 text-slate")}>
                    {own ? <ShoppingCart className="size-5" aria-hidden="true" /> : <Factory className="size-5" aria-hidden="true" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold leading-snug">
                      {l.mineral?.name ?? "Goods"}{" "}
                      <span className="font-normal text-muted">{own ? (who ? `bought from ${who}` : "bought by Wendish") : `from ${who ?? "a customer"}`}</span>
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                      <Journey step={now.step} />
                      <span className="font-medium text-ink/80">{now.text}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {l.lot_no} · {formatDate(l.arrival_date)}
                      {l.arrival_time ? ` at ${formatTime(l.arrival_time)}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <span className="font-display tabular whitespace-nowrap text-lg font-semibold leading-none">{fmtT(l.net_kg)} t</span>
                    <Badge tone={own ? "ok" : statusTone[l.status]}>{own ? "Wendish" : statusLabels[l.status]}</Badge>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
