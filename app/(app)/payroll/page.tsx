import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, CalendarDays, ChevronRight, HardHat, UserPlus, Users, Wallet } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Badge, Card, EmptyState, LinkButton, LoadProblem, StatCard } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import type { LabourEntry, SalaryPayment, Staff } from "@/lib/types";
import { cn, formatDateTime, formatMoney, todayISO } from "@/lib/utils";

export const metadata: Metadata = { title: "Salaries & wages" };

export default async function PayrollPage() {
  const supabase = await createClient();
  const today = todayISO();
  const monthStart = `${today.slice(0, 7)}-01`;
  const monthName = new Intl.DateTimeFormat("en-NG", { month: "long", timeZone: "Africa/Lagos" }).format(new Date(`${today}T12:00:00+01:00`));

  const [staffRes, payRes, labourRes] = await Promise.all([
    supabase.from("staff").select("*").order("active", { ascending: false }).order("full_name"),
    supabase.from("salary_payments").select("*").eq("period", monthStart).is("voided_at", null),
    supabase.from("labour_entries").select("*").gte("work_date", monthStart).is("voided_at", null).order("logged_at", { ascending: false }),
  ]);
  const error = staffRes.error ?? payRes.error ?? labourRes.error;
  if (error) {
    return (
      <>
        <PageHeader title="Salaries & wages" description="Permanent staff on a monthly salary, and the daily register for labourers." />
        <LoadProblem error={error} what="salaries and wages" />
      </>
    );
  }

  const staff = (staffRes.data ?? []) as Staff[];
  const pays = (payRes.data ?? []) as SalaryPayment[];
  const labour = (labourRes.data ?? []) as LabourEntry[];
  const active = staff.filter((s) => s.active);
  const bill = active.reduce((sum, s) => sum + Number(s.monthly_salary), 0);
  const paidFor = (id: string) => pays.filter((p) => p.staff_id === id && p.kind !== "bonus").reduce((sum, p) => sum + Number(p.amount), 0);
  const salaryPaid = pays.reduce((sum, p) => sum + Number(p.amount), 0);
  const labourMonth = labour.reduce((sum, l) => sum + Number(l.amount), 0);
  const todays = labour.filter((l) => l.work_date === today);
  const labourToday = todays.reduce((sum, l) => sum + Number(l.amount), 0);

  return (
    <>
      <PageHeader
        title="Salaries & wages"
        description="Permanent staff on a monthly salary, and the daily register for labourers who change from day to day."
        actions={
          <>
            <LinkButton href="/payroll/labour" variant="ok">
              <HardHat className="size-4" aria-hidden="true" /> Daily register
            </LinkButton>
            <LinkButton href="/payroll/staff/new">
              <UserPlus className="size-4" aria-hidden="true" /> Add staff
            </LinkButton>
          </>
        }
      />

      <div className="mb-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Wallet} tone="sky" label={`Salaries paid, ${monthName}`} value={formatMoney(salaryPaid)} hint={`Monthly salary bill is ${formatMoney(bill)}`} href="#staff" />
        <StatCard icon={HardHat} tone="copper" label={`Daily wages, ${monthName}`} value={formatMoney(labourMonth)} hint={`${labour.length} register ${labour.length === 1 ? "entry" : "entries"} this month`} href="/payroll/labour" />
        <StatCard icon={CalendarDays} tone="plum" label="Paid to labourers today" value={formatMoney(labourToday)} hint={`${new Set(todays.map((l) => l.worker_name.toLowerCase())).size} people on the register today`} href="/payroll/labour" />
        <StatCard icon={Users} tone="ok" label="Permanent staff" value={String(active.length)} unit={active.length === 1 ? "person" : "people"} hint="On a monthly salary" href="#staff" />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <Card id="staff" title="Permanent staff" description={`Pay status for ${monthName}`}>
          {staff.length === 0 ? (
            <EmptyState title="No permanent staff yet">
              Add each person on a monthly salary. Then record their pay here every month.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {staff.map((s) => {
                const paid = paidFor(s.id);
                const salary = Number(s.monthly_salary);
                const pct = salary > 0 ? Math.min(100, Math.round((paid / salary) * 100)) : paid > 0 ? 100 : 0;
                return (
                  <li key={s.id}>
                    <Link href={`/payroll/staff/${s.id}`} className={cn("flex items-center gap-4 px-5 py-4 transition hover:bg-brand/5", !s.active && "opacity-60")}>
                      <span aria-hidden="true" className="font-display grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-sky-300 to-blue-500 text-lg font-semibold text-white shadow-sm">
                        {s.full_name.charAt(0).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-[15px] font-semibold">{s.full_name}</span>
                          {!s.active ? <Badge tone="neutral">Left</Badge> : pct >= 100 ? <Badge tone="ok">Paid</Badge> : paid > 0 ? <Badge tone="warn">Part paid</Badge> : <Badge tone="danger">Not paid</Badge>}
                        </span>
                        <span className="block truncate text-xs text-muted">
                          {s.job_title ?? "Staff"}, {formatMoney(salary)} a month
                        </span>
                        <span aria-hidden="true" className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted/15">
                          <span className={cn("block h-full rounded-full", pct >= 100 ? "bg-ok" : "bg-highlight")} style={{ width: `${pct}%` }} />
                        </span>
                      </span>
                      <span className="hidden text-right sm:block">
                        <span className="tabular block text-sm font-semibold">{formatMoney(paid)}</span>
                        <span className="block text-xs text-muted">paid for {monthName}</span>
                      </span>
                      <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card
          title="On the register today"
          description="Labourers paid by the day"
          actions={
            <LinkButton href="/payroll/labour" variant="secondary" small>
              Open
            </LinkButton>
          }
        >
          {todays.length === 0 ? (
            <EmptyState title="Nobody yet today">
              <span className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-copper/12 text-copper">
                <BadgeCheck className="size-6" aria-hidden="true" />
              </span>
              Open the daily register to record who worked, what for and what they were paid.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {todays.slice(0, 8).map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{l.worker_name}</span>
                    <span className="block truncate text-xs text-muted">
                      {l.task}, logged {formatDateTime(l.logged_at)}
                    </span>
                  </span>
                  <span className="tabular whitespace-nowrap text-sm font-semibold">{formatMoney(Number(l.amount))}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
