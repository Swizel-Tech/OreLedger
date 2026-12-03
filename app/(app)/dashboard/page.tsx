import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, CircleDashed, XCircle } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { createClient } from "@/lib/supabase/server";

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
        ? "The OreLedger schema is installed."
        : "Run supabase/migrations/…_initial_schema.sql in the Supabase SQL editor.",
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

const tiles = [
  { label: "Lots in process", hint: "Phase 1" },
  { label: "Stock on hand", hint: "Phase 1" },
  { label: "Owed to the ED", hint: "Phase 2" },
  { label: "Due to investors", hint: "Phase 3" },
];

export default async function DashboardPage() {
  const checks = await setupChecks();

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="The ED's overview. Figures appear here as each module is built."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-xl border border-line bg-surface p-4">
            <p className="text-sm text-muted">{t.label}</p>
            <p className="tabular mt-2 text-2xl font-semibold">—</p>
            <p className="mt-1 text-xs text-muted">Live from {t.hint}</p>
          </div>
        ))}
      </div>

      <section className="mt-8 rounded-xl border border-line bg-surface">
        <h2 className="border-b border-line px-5 py-3 text-sm font-semibold">Setup checklist</h2>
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
