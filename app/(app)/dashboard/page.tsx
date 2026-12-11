import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  Award,
  Boxes,
  Check,
  CircleDashed,
  Flame,
  Lock,
  Plus,
  TrendingUp,
  Trophy,
  Truck,
  Wallet,
  XCircle,
} from "lucide-react";
import { Badge, Card, LinkButton, StatCard } from "@/components/ui";
import { appConfig } from "@/config/app";
import { createClient } from "@/lib/supabase/server";
import { statusLabels, statusTone, type LotStatus } from "@/lib/types";
import { cn, formatDate, formatMoney, formatTime, todayISO, tonnesNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

type Check = { label: string; state: "ok" | "todo" | "fail"; detail: string; href?: string };
type LotRow = {
  id: string;
  lot_no: string;
  arrival_date: string;
  arrival_time: string | null;
  net_kg: number;
  status: LotStatus;
  source: string;
  customer: { name: string } | null;
};

function greeting() {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: appConfig.timeZone }).format(new Date()),
  );
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

async function load() {
  const supabase = await createClient();
  const today = todayISO();
  const monthStart = `${today.slice(0, 7)}-01`;

  const [settings, member, lots, stock, checks, invoices, purchases] = await Promise.all([
    supabase.from("settings").select("*").maybeSingle(),
    supabase.rpc("is_app_user"),
    supabase
      .from("lots")
      .select("id, lot_no, arrival_date, arrival_time, net_kg, status, source, customer:parties!lots_customer_id_fkey(name)")
      .neq("status", "void")
      .order("arrival_date", { ascending: false })
      .order("lot_no", { ascending: false })
      .limit(1000),
    supabase.from("stock_on_hand").select("on_hand_kg"),
    supabase.from("lot_weight_check").select("lot_no, flagged").not("flagged", "is", null).order("lot_no", { ascending: false }).limit(200),
    supabase.from("invoice_summary").select("direction, balance").is("voided_at", null).gt("balance", 0.004),
    supabase.from("purchase_summary").select("balance").is("voided_at", null).gt("balance", 0.004),
  ]);
  const unpaid = (invoices.data ?? []) as { direction: "in" | "out"; balance: number }[];
  const owedIn = unpaid.filter((i) => i.direction === "in").reduce((sum, i) => sum + Number(i.balance), 0);
  const owedOut =
    unpaid.filter((i) => i.direction === "out").reduce((sum, i) => sum + Number(i.balance), 0) +
    ((purchases.data ?? []) as { balance: number }[]).reduce((sum, p) => sum + Number(p.balance), 0);

  const tablesOk = !settings.error;
  const isMember = member.data === true;
  const s = settings.data ?? {};
  const businessFilled = Boolean(s.rc_number && s.account_number);

  const setup: Check[] = [
    { label: "Signed in", state: "ok", detail: "Sign-in is working." },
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
      state: businessFilled ? "ok" : "todo",
      detail: businessFilled ? "Name, RC number and bank details are set." : "Add the RC number and bank details.",
      href: "/settings",
    },
  ];

  const all = (lots.data ?? []) as unknown as LotRow[];
  const open = all.filter((l) => ["received", "processing", "separated"].includes(l.status));
  const monthKg = all.filter((l) => l.arrival_date >= monthStart).reduce((sum, l) => sum + Number(l.net_kg), 0);
  const todayCount = all.filter((l) => l.arrival_date === today).length;
  const totalKg = all.reduce((sum, l) => sum + Number(l.net_kg), 0);
  const stockKg = ((stock.data ?? []) as { on_hand_kg: number }[]).reduce((sum, r) => sum + Number(r.on_hand_kg), 0);

  const checked = (checks.data ?? []) as { lot_no: string; flagged: boolean }[];
  const flagged = checked.filter((c) => c.flagged).length;
  let streak = 0;
  for (const c of checked) {
    if (c.flagged) break;
    streak += 1;
  }

  return {
    setup,
    recent: all.slice(0, 6),
    openCount: open.length,
    todayCount,
    monthKg,
    totalKg,
    totalLots: all.length,
    stockKg,
    flagged,
    streak,
    owedIn,
    owedOut,
    moneyReady: !invoices.error,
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

/** The month's progress as a ring: sky blue on the way, green with a tick once the target is met. */
function TargetRing({ pct, met, hasTarget }: { pct: number; met: boolean; hasTarget: boolean }) {
  const size = 168;
  const stroke = 14;
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const shown = Math.min(Math.max(pct, 0), 100);
  const label = !hasTarget ? "No monthly target set" : met ? "Monthly target met" : `${Math.round(pct)}% of the monthly target`;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id="target-arc" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={met ? "#8ff0c0" : "#7cc8ff"} />
            <stop offset="100%" stopColor={met ? "#01be64" : "#1d8fe0"} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#fff" strokeOpacity={0.1} strokeWidth={stroke} />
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
          style={{ "--ring-length": length, filter: `drop-shadow(0 0 10px ${met ? "rgba(1,190,100,.55)" : "rgba(92,184,255,.5)"})` } as React.CSSProperties}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        {met ? (
          <div className="flex flex-col items-center">
            <span className="grid size-14 place-items-center rounded-full bg-leaf text-white shadow-lg shadow-leaf/40">
              <Check className="size-8" strokeWidth={3} aria-hidden="true" />
            </span>
            <p className="mt-2 text-xs font-semibold text-[#8ff0c0]">Target met</p>
          </div>
        ) : (
          <div>
            <p className="font-display tabular text-[2.6rem] font-semibold leading-none text-white">{hasTarget ? `${Math.round(pct)}%` : "—"}</p>
            <p className="mt-1.5 text-xs text-side-muted">{hasTarget ? "of target" : "no target"}</p>
          </div>
        )}
      </div>
    </div>
  );
}

const stateIcon = {
  ok: null,
  todo: <CircleDashed className="size-5 text-warn" aria-label="To do" />,
  fail: <XCircle className="size-5 text-danger" aria-label="Needs attention" />,
};

export default async function DashboardPage() {
  const d = await load();
  const todo = d.setup.filter((c) => c.state !== "ok");
  const monthTonnes = d.monthKg / 1000;
  const pct = d.target > 0 ? (monthTonnes / d.target) * 100 : 0;
  const toGo = Math.max(d.target - monthTonnes, 0);
  const over = Math.max(monthTonnes - d.target, 0);
  const met = d.target > 0 && monthTonnes >= d.target;
  const fmt = (n: number) => n.toLocaleString("en-NG", { maximumFractionDigits: 2 });
  const unit = (n: number) => (n === 1 ? "tonne" : "tonnes");

  const milestones = [
    { label: "First delivery", detail: "Record one truckload", earned: d.totalLots >= 1 },
    { label: "Ten deliveries", detail: "10 truckloads through the shed", earned: d.totalLots >= 10 },
    { label: "100 tonnes", detail: "Total weighed in", earned: d.totalKg >= 100_000 },
    { label: "Clean five", detail: "5 deliveries in a row within tolerance", earned: d.streak >= 5 },
    { label: "500 tonnes", detail: "Total weighed in", earned: d.totalKg >= 500_000 },
    { label: "Target met", detail: `Hit the ${d.monthName} target`, earned: d.target > 0 && monthTonnes >= d.target },
  ];
  const earned = milestones.filter((m) => m.earned).length;

  return (
    <>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[2rem] font-semibold leading-tight sm:text-4xl">{greeting()}</h1>
          <p className="mt-1.5 text-[15px] text-muted">
            {d.todayCount === 0
              ? "No trucks weighed in yet today."
              : `${d.todayCount} ${d.todayCount === 1 ? "truck" : "trucks"} weighed in today.`}{" "}
            {d.openCount > 0 && `${d.openCount} ${d.openCount === 1 ? "delivery is" : "deliveries are"} still open.`}
          </p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* The month's tonnage against the target: the one figure the shed runs on. */}
        <section className="side-glass relative overflow-hidden rounded-3xl border border-white/10 p-6 text-side-ink shadow-xl shadow-brand/25 sm:p-7 lg:col-span-2">
          <span aria-hidden="true" className={cn("pointer-events-none absolute -left-16 -top-20 size-64 rounded-full blur-3xl", met ? "bg-leaf/25" : "bg-highlight/20")} />
          <div className="relative flex flex-col items-center gap-6 text-center sm:flex-row sm:items-center sm:gap-7 sm:text-left">
            <TargetRing pct={pct} met={met} hasTarget={d.target > 0} />

            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-side-muted">Weighed in this {d.monthName}</p>
              <p className="mt-1.5 flex items-baseline justify-center gap-2 sm:justify-start">
                <span className="font-display tabular text-6xl font-semibold leading-none tracking-tight text-white sm:text-7xl">{tonnesNumber(d.monthKg)}</span>
                <span className="text-xl font-medium text-highlight">tonnes</span>
              </p>
              {d.target > 0 ? (
                <p className={cn("mt-4 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-semibold", met ? "bg-leaf/20 text-[#8ff0c0]" : "bg-white/10 text-white")}>
                  {met ? <Trophy className="size-4" aria-hidden="true" /> : <TrendingUp className="size-4" aria-hidden="true" />}
                  {met
                    ? over > 0
                      ? `Target met, ${fmt(over)} ${unit(over)} over`
                      : "Target met"
                    : `${fmt(toGo)} ${unit(toGo)} to go`}
                </p>
              ) : (
                <p className="mt-4 text-sm text-side-ink">
                  No monthly target yet.{" "}
                  <Link href="/settings" className="font-semibold text-white underline underline-offset-4">
                    Set one in Settings
                  </Link>{" "}
                  to track progress here.
                </p>
              )}
            </div>
          </div>

          {d.target > 0 && (
            <div className="relative mt-7">
              {/* The track is the whole month's target; past it, the bar stays full and the extra is named above. */}
              <div className="h-2.5 overflow-hidden rounded-full bg-white/10" role="presentation">
                <div
                  className={cn("h-full rounded-full bg-gradient-to-r", met ? "from-highlight via-leaf to-[#8ff0c0]" : "from-highlight to-brand")}
                  style={{ width: `${Math.max(Math.min(pct, 100), pct > 0 ? 3 : 0)}%` }}
                />
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
                {[
                  { label: "Monthly target", value: `${fmt(d.target)} t` },
                  met ? { label: "Reached", value: `${pct >= 1000 ? `${fmt(Math.round(pct / 100))}×` : `${Math.round(pct)}%`}` } : { label: "Still to weigh in", value: `${fmt(toGo)} t` },
                  met ? { label: `Days left in ${d.monthName}`, value: String(d.daysLeft) } : { label: `Needed each day (${d.daysLeft} left)`, value: `${fmt(toGo / Math.max(d.daysLeft, 1))} t` },
                ].map((t) => (
                  <div key={t.label} className="rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-2.5 text-left sm:px-4 sm:py-3">
                    <dt className="text-[11px] leading-tight text-side-muted sm:text-xs">{t.label}</dt>
                    <dd className="font-display tabular mt-1 text-lg font-semibold leading-none text-white sm:text-xl">{t.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-surface p-6 shadow-card">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium text-muted">Clean weight streak</p>
            <span className={cn("grid size-9 place-items-center rounded-xl", d.streak > 0 ? "bg-copper/12 text-copper" : "bg-muted/10 text-muted")}>
              <Flame className="size-[18px]" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 flex items-baseline gap-1.5">
            <span className="font-display tabular text-6xl font-semibold leading-none">{d.streak}</span>
            <span className="text-sm font-medium text-muted">{d.streak === 1 ? "delivery" : "deliveries"} in a row</span>
          </p>
          <p className="mt-3 text-sm text-muted">
            {d.streak > 0
              ? "Separated deliveries whose weights added up, counted back from the latest."
              : "Starts counting when a separated delivery's weights add up within the tolerance."}
          </p>
        </section>
      </div>

      <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Truck} tone="slate" label="Goods in process" value={String(d.openCount)} hint="Received, in separation or awaiting settlement" href="/lots" />
        <StatCard icon={Boxes} tone="brand" label="Wendish stock" value={tonnesNumber(d.stockKg)} unit="tonnes" hint="All minerals on hand" href="/stock" />
        <StatCard
          icon={AlertTriangle}
          tone={d.flagged ? "danger" : "ok"}
          label="Weight check flags"
          value={String(d.flagged)}
          hint={d.flagged ? "Deliveries with weight unaccounted for" : "Every separated delivery adds up"}
          href="/lots?show=all"
        />
        <StatCard
          icon={Wallet}
          tone="plum"
          label="Owed to Wendish"
          value={d.moneyReady ? formatMoney(d.owedIn) : "—"}
          hint={d.moneyReady ? `Wendish owes ${formatMoney(d.owedOut)}` : "Run the Phase 2 database file to switch this on"}
          href="/invoices"
        />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card title="Latest goods in" className="lg:col-span-2" actions={<Link href="/lots" className="text-sm font-medium text-brand hover:underline">See all</Link>}>
          {d.recent.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-10 text-center">
              <WeighbridgeArt className="w-full max-w-sm" />
              <p className="font-display mt-5 text-xl font-semibold">The scale is clear</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-muted">
                When a truck is weighed in, it shows up here with its tonnage and where it has got to.
              </p>
              <ol className="mt-5 flex flex-wrap justify-center gap-2 text-xs font-medium text-muted">
                {["Weigh in", "Separate", "Settle"].map((step, i) => (
                  <li key={step} className="flex items-center gap-1.5 rounded-full border border-line bg-surface-2 py-1 pl-1 pr-3">
                    <span className="grid size-5 place-items-center rounded-full bg-brand text-[11px] text-brand-ink">{i + 1}</span>
                    {step}
                  </li>
                ))}
              </ol>
              <LinkButton href="/lots/new" className="mt-6">
                <Plus className="size-4" aria-hidden="true" /> Record the first delivery
              </LinkButton>
            </div>
          ) : (
            <>
              <ul className="divide-y divide-line">
                {d.recent.map((l) => (
                  <li key={l.id}>
                    <Link href={`/lots/${l.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 transition hover:bg-surface-2">
                      <span className="hidden size-10 shrink-0 place-items-center rounded-xl bg-slate/12 text-slate sm:grid">
                        <Truck className="size-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1 basis-48">
                        <p className="text-[15px] font-semibold sm:truncate">
                          {l.lot_no} <span className="font-normal text-muted">from {l.source === "own_purchase" ? "Wendish stock" : (l.customer?.name ?? "customer")}</span>
                        </p>
                        <p className="text-xs text-muted">
                          {formatDate(l.arrival_date)}
                          {l.arrival_time ? ` at ${formatTime(l.arrival_time)}` : ""}
                        </p>
                      </div>
                      <p className="font-display tabular whitespace-nowrap text-lg font-semibold">{tonnesNumber(l.net_kg)} t</p>
                      <Badge tone={statusTone[l.status]}>{statusLabels[l.status]}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
              {d.recent.length < 5 && (
                <div className="border-t border-line p-4">
                  <Link
                    href="/lots/new"
                    className="flex items-center gap-4 rounded-xl border-2 border-dashed border-line px-4 py-4 text-sm text-muted transition hover:border-brand/50 hover:text-ink"
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand">
                      <Plus className="size-5" aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-[15px] font-semibold text-ink">Next truck</span>
                      Weigh in the next load and it lands here.
                    </span>
                    <WeighbridgeArt className="ml-auto hidden h-14 w-auto opacity-70 sm:block" />
                  </Link>
                </div>
              )}
            </>
          )}
        </Card>

        <Card title="Milestones" description={`${earned} of ${milestones.length} reached`}>
          <ul className="grid grid-cols-2 gap-3 p-5">
            {milestones.map((m) => (
              <li
                key={m.label}
                className={cn(
                  "rounded-xl border p-3",
                  m.earned ? "border-accent/50 bg-accent/10" : "border-dashed border-line",
                )}
              >
                <span className={cn("grid size-8 place-items-center rounded-full", m.earned ? "bg-accent text-white" : "bg-muted/10 text-muted")}>
                  {m.earned ? <Award className="size-4" aria-hidden="true" /> : <Lock className="size-3.5" aria-hidden="true" />}
                </span>
                <p className={cn("mt-2 text-sm font-semibold", !m.earned && "text-muted")}>{m.label}</p>
                <p className="text-xs text-muted">{m.detail}</p>
              </li>
            ))}
          </ul>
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
