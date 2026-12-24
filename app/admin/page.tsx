import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Hourglass, MessageSquare, Users } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Badge, Card, EmptyState, IconChip, LoadProblem, td, th } from "@/components/ui";
import { ago, isQuiet, statusLabels, type CompanyRow } from "@/lib/platform";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Overview" };

type Day = { day: string; changes: number; companies: number };

function Tile({ icon, tone, label, value, note, href }: { icon: typeof Users; tone: "brand" | "ok" | "copper" | "plum"; label: string; value: string | number; note?: string; href?: string }) {
  const inner = (
    <div className="glass glass-lit flex h-full items-center gap-4 rounded-2xl p-5">
      <IconChip icon={icon} tone={tone} />
      <div className="min-w-0">
        <p className="text-sm text-muted">{label}</p>
        <p className="font-display tabular text-3xl font-semibold leading-tight">{value}</p>
        {note && <p className="text-xs text-muted">{note}</p>}
      </div>
    </div>
  );
  return href ? (
    <Link href={href} className="block rounded-2xl transition hover:brightness-105">
      {inner}
    </Link>
  ) : (
    inner
  );
}

/** Records added or changed across every company, one bar a day. */
function ActivityBars({ days }: { days: Day[] }) {
  const most = Math.max(...days.map((d) => Number(d.changes)), 1);
  const label = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <div className="p-5">
      <div className="flex h-40 items-end gap-[3px]" role="img" aria-label={`Records added or changed each day for the last ${days.length} days`}>
        {days.map((d) => (
          <div key={d.day} className="group relative flex h-full flex-1 items-end" title={`${label(d.day)}: ${d.changes} changes by ${d.companies} ${Number(d.companies) === 1 ? "company" : "companies"}`}>
            <div className={cn("w-full rounded-t-sm", Number(d.changes) > 0 ? "bg-brand" : "bg-line")} style={{ height: `${Math.max((Number(d.changes) / most) * 100, 2)}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted">
        <span>{days[0] ? label(days[0].day) : ""}</span>
        <span>Busiest day: {most.toLocaleString("en-NG")} changes</span>
        <span>{days.length ? label(days[days.length - 1].day) : ""}</span>
      </div>
    </div>
  );
}

export default async function AdminOverview() {
  const supabase = await createClient();
  const [overview, activity] = await Promise.all([supabase.rpc("platform_overview"), supabase.rpc("platform_activity")]);
  if (overview.error) {
    return (
      <>
        <PageHeader title="Overview" />
        <LoadProblem error={overview.error} what="companies" />
      </>
    );
  }
  const rows = (overview.data ?? []) as CompanyRow[];
  const days = (activity.data ?? []) as Day[];
  const active = rows.filter((c) => c.status === "active");
  const waiting = rows.filter((c) => c.status === "pending");
  const unread = rows.filter((c) => Number(c.unread) > 0);
  const people = active.reduce((sum, c) => sum + Number(c.people_active), 0);
  const usedThisWeek = active.filter((c) => Number(c.changes_7d) > 0).length;
  const quiet = active.filter(isQuiet);
  const byUse = [...active].sort((a, b) => Number(b.changes_30d) - Number(a.changes_30d));
  const mostUse = Math.max(...byUse.map((c) => Number(c.changes_30d)), 1);

  return (
    <>
      <PageHeader title="Overview" description="Every company on Mineralserv and how much each one uses it. Their records stay private: these are counts, never amounts or names." />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Tile icon={Building2} tone="brand" label="Active companies" value={active.length} note={`${usedThisWeek} used it in the last 7 days`} href="/admin/companies" />
        <Tile icon={Hourglass} tone="copper" label="Waiting for approval" value={waiting.length} note={waiting.length ? "Open Companies to decide" : "Nobody is waiting"} href="/admin/companies" />
        <Tile icon={Users} tone="ok" label="People with a sign-in" value={people} note="Across active companies" />
        <Tile icon={MessageSquare} tone="plum" label="Unread conversations" value={unread.length} note={unread.length ? unread.map((c) => c.name).slice(0, 2).join(", ") : "All caught up"} href={unread[0] ? `/admin/companies/${unread[0].id}` : undefined} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card title="Activity" description="Records added or changed across all companies, last 30 days">
          {days.length ? <ActivityBars days={days} /> : <EmptyState title="No activity yet" />}
        </Card>
        <Card title="Needs a look" description="Things worth acting on">
          {waiting.length + unread.length + quiet.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-muted">Nothing needs you right now.</p>
          ) : (
            <ul className="divide-y divide-line/60">
              {waiting.map((c) => (
                <li key={`w-${c.id}`}>
                  <Link href={`/admin/companies/${c.id}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm transition hover:bg-brand/5">
                    <span className="min-w-0 truncate font-medium">{c.name}</span>
                    <Badge tone="warn">Approve or reject</Badge>
                  </Link>
                </li>
              ))}
              {unread.map((c) => (
                <li key={`u-${c.id}`}>
                  <Link href={`/admin/companies/${c.id}#messages`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm transition hover:bg-brand/5">
                    <span className="min-w-0 truncate font-medium">{c.name}</span>
                    <Badge tone="plum">{Number(c.unread)} new {Number(c.unread) === 1 ? "message" : "messages"}</Badge>
                  </Link>
                </li>
              ))}
              {quiet.map((c) => (
                <li key={`q-${c.id}`}>
                  <Link href={`/admin/companies/${c.id}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm transition hover:bg-brand/5">
                    <span className="min-w-0 truncate font-medium">{c.name}</span>
                    <Badge tone="neutral">Quiet: last used {ago(c.last_activity)}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="How much each company uses it" description="Active companies, busiest first" className="mt-6">
        {byUse.length === 0 ? (
          <EmptyState title="No active companies yet" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[52rem]">
              <thead>
                <tr className="border-b border-line/70">
                  <th scope="col" className={th}>Company</th>
                  <th scope="col" className={th}>Changes, 30 days</th>
                  <th scope="col" className={cn(th, "text-right")}>People</th>
                  <th scope="col" className={cn(th, "text-right")}>Deliveries</th>
                  <th scope="col" className={cn(th, "text-right")}>Invoices</th>
                  <th scope="col" className={cn(th, "text-right")}>Sales</th>
                  <th scope="col" className={cn(th, "text-right")}>Contacts</th>
                  <th scope="col" className={th}>Last used</th>
                </tr>
              </thead>
              <tbody>
                {byUse.map((c) => (
                  <tr key={c.id} className="border-b border-line/50 last:border-0">
                    <th scope="row" className={cn(td, "text-left font-medium")}>
                      <Link href={`/admin/companies/${c.id}`} className="text-brand underline-offset-2 hover:underline">
                        {c.name}
                      </Link>
                      {!c.has_logo && <span className="ml-2 text-xs font-normal text-muted">no logo yet</span>}
                    </th>
                    <td className={td}>
                      <span className="flex items-center gap-2">
                        <span className="h-2 w-28 overflow-hidden rounded-full bg-line" aria-hidden="true">
                          <span className="block h-full rounded-full bg-brand" style={{ width: `${(Number(c.changes_30d) / mostUse) * 100}%` }} />
                        </span>
                        <span className="tabular text-xs font-semibold">{Number(c.changes_30d).toLocaleString("en-NG")}</span>
                      </span>
                    </td>
                    <td className={cn(td, "tabular text-right")}>{Number(c.people_active)}</td>
                    <td className={cn(td, "tabular text-right")}>{Number(c.deliveries).toLocaleString("en-NG")}</td>
                    <td className={cn(td, "tabular text-right")}>{Number(c.invoices).toLocaleString("en-NG")}</td>
                    <td className={cn(td, "tabular text-right")}>{Number(c.sales).toLocaleString("en-NG")}</td>
                    <td className={cn(td, "tabular text-right")}>{Number(c.contacts).toLocaleString("en-NG")}</td>
                    <td className={cn(td, "text-muted")}>{ago(c.last_activity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {rows.some((c) => c.status === "suspended" || c.status === "rejected") && (
        <p className="mt-4 text-sm text-muted">
          {rows.filter((c) => c.status === "suspended").length} switched off, {rows.filter((c) => c.status === "rejected").length} rejected. See them under{" "}
          <Link href="/admin/companies" className="font-medium text-brand underline-offset-2 hover:underline">
            Companies
          </Link>
          . Status key: {Object.values(statusLabels).map((s) => s.text).join(", ")}.
        </p>
      )}
    </>
  );
}
