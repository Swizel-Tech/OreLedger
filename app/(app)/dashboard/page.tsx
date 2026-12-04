import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  Award,
  Boxes,
  CheckCircle2,
  CircleDashed,
  Flame,
  Lock,
  Plus,
  Truck,
  Wallet,
  XCircle,
} from "lucide-react";
import { Badge, Card, EmptyState, LinkButton, Ring, StatCard } from "@/components/ui";
import { appConfig } from "@/config/app";
import { createClient } from "@/lib/supabase/server";
import { statusLabels, statusTone, type LotStatus } from "@/lib/types";
import { cn, formatDate, formatTime, todayISO, tonnesNumber } from "@/lib/utils";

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

  const [settings, member, lots, stock, checks] = await Promise.all([
    supabase.from("settings").select("*").maybeSingle(),
    supabase.rpc("is_app_user"),
    supabase
      .from("lots")
      .select("id, lot_no, arrival_date, arrival_time, net_kg, status, source, customer:parties(name)")
      .neq("status", "void")
      .order("arrival_date", { ascending: false })
      .order("lot_no", { ascending: false })
      .limit(1000),
    supabase.from("stock_on_hand").select("on_hand_kg"),
    supabase.from("lot_weight_check").select("lot_no, flagged").not("flagged", "is", null).order("lot_no", { ascending: false }).limit(200),
  ]);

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
    target: Number(s.monthly_target_tonnes ?? 0),
    monthName: new Intl.DateTimeFormat(appConfig.locale, { month: "long", timeZone: appConfig.timeZone }).format(new Date()),
  };
}

const stateIcon = {
  ok: <CheckCircle2 className="size-5 text-ok" aria-label="Done" />,
  todo: <CircleDashed className="size-5 text-warn" aria-label="To do" />,
  fail: <XCircle className="size-5 text-danger" aria-label="Needs attention" />,
};

export default async function DashboardPage() {
  const d = await load();
  const setupDone = d.setup.every((c) => c.state === "ok");
  const monthTonnes = d.monthKg / 1000;
  const pct = d.target > 0 ? (monthTonnes / d.target) * 100 : 0;
  const toGo = Math.max(d.target - monthTonnes, 0);

  const milestones = [
    { label: "First lot", detail: "Record one truckload", earned: d.totalLots >= 1 },
    { label: "Ten lots", detail: "10 truckloads through the shed", earned: d.totalLots >= 10 },
    { label: "100 tonnes", detail: "Total weighed in", earned: d.totalKg >= 100_000 },
    { label: "Clean five", detail: "5 lots in a row within tolerance", earned: d.streak >= 5 },
    { label: "500 tonnes", detail: "Total weighed in", earned: d.totalKg >= 500_000 },
    { label: "Target met", detail: `Hit the ${d.monthName} target`, earned: d.target > 0 && monthTonnes >= d.target },
  ];
  const earned = milestones.filter((m) => m.earned).length;

  return (
    <>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[15px] text-muted">{formatDate(new Date())}</p>
          <h1 className="font-display text-[2rem] font-semibold leading-tight sm:text-4xl">{greeting()}</h1>
          <p className="mt-1.5 text-[15px] text-muted">
            {d.todayCount === 0
              ? "No trucks weighed in yet today."
              : `${d.todayCount} ${d.todayCount === 1 ? "truck" : "trucks"} weighed in today.`}{" "}
            {d.openCount > 0 && `${d.openCount} ${d.openCount === 1 ? "lot is" : "lots are"} still open.`}
          </p>
        </div>
        <LinkButton href="/lots/new">
          <Plus className="size-4" aria-hidden="true" /> New lot
        </LinkButton>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* The month's tonnage against the target: the one figure the shed runs on. */}
        <section className="flex flex-wrap items-center gap-6 rounded-2xl bg-side p-6 text-side-ink shadow-card lg:col-span-2">
          <Ring pct={pct} size={156} tone="brass" label={d.target > 0 ? `${Math.round(pct)}% of the monthly target` : "No monthly target set"}>
            <div>
              <p className="font-display tabular text-4xl font-semibold leading-none text-white">{d.target > 0 ? `${Math.round(pct)}%` : "—"}</p>
              <p className="mt-1 text-xs text-side-muted">of target</p>
            </div>
          </Ring>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-side-muted">Weighed in this {d.monthName}</p>
            <p className="mt-1 flex items-baseline gap-2">
              <span className="font-display tabular text-6xl font-semibold leading-none text-white">{tonnesNumber(d.monthKg)}</span>
              <span className="text-lg font-medium text-[var(--accent)]">tonnes</span>
            </p>
            <p className="mt-3 text-sm text-side-ink">
              {d.target <= 0 ? (
                <>
                  No monthly target yet.{" "}
                  <Link href="/settings" className="font-medium text-white underline">
                    Set one in Settings
                  </Link>{" "}
                  to track progress here.
                </>
              ) : toGo > 0 ? (
                `${toGo.toLocaleString("en-NG", { maximumFractionDigits: 2 })} tonnes to go to reach ${d.target.toLocaleString("en-NG")} tonnes.`
              ) : (
                `Target of ${d.target.toLocaleString("en-NG")} tonnes reached.`
              )}
            </p>
          </div>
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
            <span className="text-sm font-medium text-muted">{d.streak === 1 ? "lot" : "lots"} in a row</span>
          </p>
          <p className="mt-3 text-sm text-muted">
            {d.streak > 0
              ? "Separated lots whose weights added up, counted back from the latest."
              : "Starts counting when a separated lot's weights add up within the tolerance."}
          </p>
        </section>
      </div>

      <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Truck} tone="slate" label="Lots in process" value={String(d.openCount)} hint="Received, in separation or awaiting settlement" href="/lots" />
        <StatCard icon={Boxes} tone="brand" label="Wendish stock" value={tonnesNumber(d.stockKg)} unit="tonnes" hint="All minerals on hand" href="/stock" />
        <StatCard
          icon={AlertTriangle}
          tone={d.flagged ? "danger" : "ok"}
          label="Weight check flags"
          value={String(d.flagged)}
          hint={d.flagged ? "Lots with weight unaccounted for" : "Every separated lot adds up"}
          href="/lots?show=all"
        />
        <StatCard icon={Wallet} tone="plum" label="Owed to Wendish" value="—" hint="Arrives with invoices in Phase 2" />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card title="Latest lots" className="lg:col-span-2" actions={<Link href="/lots" className="text-sm font-medium text-brand hover:underline">See all</Link>}>
          {d.recent.length === 0 ? (
            <EmptyState title="No lots yet">Record the first truckload with “New lot”.</EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {d.recent.map((l) => (
                <li key={l.id}>
                  <Link href={`/lots/${l.id}`} className="flex items-center gap-4 px-5 py-3.5 transition hover:bg-surface-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold">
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

      {!setupDone && (
        <Card title="Finish setting up" className="mt-5">
          <ul className="divide-y divide-line">
            {d.setup.map((c) => (
              <li key={c.label} className="flex items-start gap-3 px-5 py-3.5">
                {stateIcon[c.state]}
                <div className="flex-1">
                  <p className="text-sm font-medium">{c.label}</p>
                  <p className="text-sm text-muted">{c.detail}</p>
                </div>
                {c.href && c.state !== "ok" && (
                  <Link href={c.href} className="text-sm font-medium text-brand hover:underline">
                    Open
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
