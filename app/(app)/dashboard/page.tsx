import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, CircleDashed, XCircle } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { createClient } from "@/lib/supabase/server";
import { cn, formatKg } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

type Check = { label: string; state: "ok" | "todo" | "fail"; detail: string; href?: string };

async function setupChecks(): Promise<Check[]> {
  const supabase = await createClient();

  const settings = await supabase
    .from("settings")
    .select("business_name, rc_number, account_number")
    .maybeSingle();
  const tablesOk = !settings.error;

  const member = tablesOk ? await supabase.rpc("is_app_user") : null;
  const isMember = member?.data === true;

  const businessFilled = Boolean(settings.data?.rc_number && settings.data?.account_number);

  return [
    { label: "Signed in", state: "ok", detail: "Supabase sign-in is working." },
    {
      label: "Database tables",
      state: tablesOk ? "ok" : "fail",
      detail: tablesOk
        ? "The database schema is installed."
        : "Run both files in supabase/migrations/ in the Supabase SQL editor, in order.",
    },
    {
      label: "Access granted",
      state: !tablesOk ? "todo" : isMember ? "ok" : "fail",
      detail: isMember
        ? "This account is on the access list."
        : "Add this user to the app_users table (see README, step 4). Until then every record is hidden.",
    },
    {
      label: "Business details for invoices",
      state: businessFilled ? "ok" : "todo",
      detail: businessFilled
        ? "Name, RC number and bank details are set."
        : "Add the business name, RC number and bank details.",
      href: "/settings",
    },
  ];
}

const stateIcon = {
  ok: <CheckCircle2 className="size-5 text-ok" aria-label="Done" />,
  todo: <CircleDashed className="size-5 text-warn" aria-label="To do" />,
  fail: <XCircle className="size-5 text-danger" aria-label="Needs attention" />,
};

type Tile = { label: string; value: string; hint: string; href?: string; alert?: boolean };

async function loadTiles(): Promise<Tile[]> {
  const supabase = await createClient();
  const [open, stock, flagged] = await Promise.all([
    supabase.from("lots").select("id", { count: "exact", head: true }).in("status", ["received", "processing", "separated"]),
    supabase.from("stock_on_hand").select("on_hand_kg"),
    supabase.from("lot_weight_check").select("lot_id", { count: "exact", head: true }).eq("flagged", true),
  ]);
  const stockKg = (stock.data ?? []).reduce((sum, r) => sum + Number(r.on_hand_kg), 0);
  const flaggedCount = flagged.count ?? 0;
  return [
    { label: "Lots in process", value: open.error ? "—" : String(open.count ?? 0), hint: "Received, in separation or awaiting settlement", href: "/lots" },
    { label: "Stock on hand", value: stock.error ? "—" : formatKg(stockKg), hint: "All minerals the company owns", href: "/stock" },
    {
      label: "Weight check flags",
      value: flagged.error ? "—" : String(flaggedCount),
      hint: flaggedCount ? "Lots with weight unaccounted for" : "No lots outside the tolerance",
      href: "/lots?show=all",
      alert: flaggedCount > 0,
    },
    { label: "Owed to the ED", value: "—", hint: "Live from Phase 2" },
  ];
}

export default async function DashboardPage() {
  const [checks, tiles] = await Promise.all([setupChecks(), loadTiles()]);
  const setupDone = checks.every((c) => c.state === "ok");

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="The ED's overview of the shed. More figures appear as each module is built."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((t) => {
          const body = (
            <>
              <p className="text-sm text-muted">{t.label}</p>
              <p className={cn("tabular mt-2 text-2xl font-semibold", t.alert && "text-danger")}>{t.value}</p>
              <p className="mt-1 text-xs text-muted">{t.hint}</p>
            </>
          );
          const cls = "rounded-xl border border-line bg-surface p-4";
          return t.href ? (
            <Link key={t.label} href={t.href} className={cn(cls, "transition hover:border-brand")}>
              {body}
            </Link>
          ) : (
            <div key={t.label} className={cls}>
              {body}
            </div>
          );
        })}
      </div>

      <section className="mt-8 rounded-xl border border-line bg-surface">
        <h2 className="border-b border-line px-5 py-3 text-sm font-semibold">
          Setup checklist{setupDone && <span className="ml-2 font-normal text-ok">All done</span>}
        </h2>
        <ul className="divide-y divide-line">
          {checks.map((c) => (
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
      </section>
    </>
  );
}
