import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Clock, HardHat } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, EmptyState, LoadProblem } from "@/components/ui";
import { getAccess } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import { methodLabels, type LabourEntry } from "@/lib/types";
import { cn, formatDate, formatDateTime, formatMoney, formatTime, nowTime, todayISO } from "@/lib/utils";
import { voidLabourEntry } from "../actions";
import { LabourForm } from "../forms";
import { ConfirmRemove } from "@/components/confirm-remove";

export const metadata: Metadata = { title: "Daily register" };

const shift = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const weekday = (iso: string) => new Intl.DateTimeFormat("en-NG", { weekday: "short", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));

export default async function LabourPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const params = await searchParams;
  const today = todayISO();
  const date = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) && params.date <= today ? params.date : today;
  const weekStart = shift(today, -6);

  const supabase = await createClient();
  const [dayRes, weekRes, lotsRes, namesRes] = await Promise.all([
    supabase.from("labour_entries").select("*, lot:lots(lot_no)").eq("work_date", date).is("voided_at", null).order("logged_at", { ascending: false }),
    supabase.from("labour_entries").select("work_date, amount").gte("work_date", weekStart).is("voided_at", null),
    supabase.from("lots").select("id, lot_no").is("voided_at", null).order("created_at", { ascending: false }).limit(30),
    supabase.from("labour_entries").select("worker_name").is("voided_at", null).order("logged_at", { ascending: false }).limit(300),
  ]);

  const header = (
    <PageHeader
      back={{ href: "/payroll", label: "Salaries & wages" }}
      title="Daily register"
      description="Labourers and temporary workers: who worked, what they were paid for, how much, and when it was logged."
    />
  );
  if (dayRes.error) {
    return (
      <>
        {header}
        <LoadProblem error={dayRes.error} what="daily register" />
      </>
    );
  }

  const entries = (dayRes.data ?? []) as (LabourEntry & { lot: { lot_no: string } | null })[];
  const total = entries.reduce((sum, l) => sum + Number(l.amount), 0);
  const people = new Set(entries.map((l) => l.worker_name.toLowerCase())).size;
  const week = (weekRes.data ?? []) as { work_date: string; amount: number }[];
  const days = Array.from({ length: 7 }, (_, i) => shift(weekStart, i)).map((d) => {
    const rows = week.filter((w) => w.work_date === d);
    return { date: d, count: rows.length, total: rows.reduce((sum, w) => sum + Number(w.amount), 0) };
  });
  const access = await getAccess();
  const me = access?.fullName ?? "";
  const payers = [...new Set([me, ...entries.map((l) => l.paid_by ?? "")].filter(Boolean))];
  const knownNames = [...new Set(((namesRes.data ?? []) as { worker_name: string }[]).map((n) => n.worker_name))].slice(0, 80);

  return (
    <>
      {header}

      {/* The last seven days: tap a day to open its register. */}
      <nav aria-label="Days" className="mb-6 flex items-stretch gap-2 overflow-x-auto pb-1">
        <Link href={`/payroll/labour?date=${shift(date, -1)}`} aria-label="Previous day" className="glass grid w-10 shrink-0 place-items-center rounded-2xl text-muted hover:text-ink">
          <ChevronLeft className="size-5" />
        </Link>
        {days.map((d) => (
          <Link
            key={d.date}
            href={`/payroll/labour?date=${d.date}`}
            aria-current={d.date === date ? "date" : undefined}
            className={cn("min-w-[5.5rem] flex-1 rounded-2xl px-3 py-2.5 text-center transition", d.date === date ? "bg-brand text-brand-ink shadow-lg shadow-brand/30" : "glass hover:border-brand/40")}
          >
            <span className="block text-xs opacity-80">{d.date === today ? "Today" : weekday(d.date)}</span>
            <span className="font-display block text-lg font-semibold leading-tight">{Number(d.date.slice(8))}</span>
            <span className="tabular block text-[11px] opacity-80">{d.count ? formatMoney(d.total) : "No entries"}</span>
          </Link>
        ))}
        {date < today ? (
          <Link href={`/payroll/labour?date=${shift(date, 1)}`} aria-label="Next day" className="glass grid w-10 shrink-0 place-items-center rounded-2xl text-muted hover:text-ink">
            <ChevronRight className="size-5" />
          </Link>
        ) : (
          <span className="w-10 shrink-0" />
        )}
      </nav>

      <div className="flex flex-col gap-6">
        <LabourForm key={date} payers={payers} me={me} date={date} today={today} now={nowTime()} lots={(lotsRes.data ?? []) as { id: string; lot_no: string }[]} knownNames={knownNames} />

        <Card
          title={`Register for ${formatDate(date)}`}
          description={entries.length ? `${people} ${people === 1 ? "person" : "people"}, ${entries.length} ${entries.length === 1 ? "entry" : "entries"}` : undefined}
          actions={entries.length > 0 && <span className="font-display tabular text-xl font-semibold text-copper">{formatMoney(total)}</span>}
        >
          {entries.length === 0 ? (
            <EmptyState title="Nobody on the register for this day">
              <span className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-copper/12 text-copper">
                <HardHat className="size-6" aria-hidden="true" />
              </span>
              Add each labourer with the form above as they are paid.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {entries.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                  <span aria-hidden="true" className="font-display grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-orange-300 to-amber-500 text-base font-semibold text-white">
                    {l.worker_name.charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold">
                      {l.worker_name}
                      {l.phone ? <span className="ml-2 text-xs font-normal text-muted">{l.phone}</span> : null}
                    </p>
                    <p className="truncate text-sm text-muted">
                      {l.task}
                      {l.tonnes && l.rate_per_tonne ? `, ${Number(l.tonnes).toLocaleString("en-NG")} t at ${formatMoney(Number(l.rate_per_tonne))}/t` : ""}
                      {l.lot ? `, for ${l.lot.lot_no}` : ""}
                      {l.notes ? `. ${l.notes}` : ""}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-muted">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3" aria-hidden="true" /> Logged {formatDateTime(l.logged_at)}
                      </span>
                      {l.time_in ? (
                        <span>
                          Worked {formatTime(l.time_in)}
                          {l.time_out ? ` to ${formatTime(l.time_out)}` : ""}
                        </span>
                      ) : null}
                      <span>
                        {methodLabels[l.method] ?? "Other"}
                        {l.paid_by ? `, paid by ${l.paid_by}` : ""}
                      </span>
                    </p>
                  </div>
                  <span className="font-display tabular whitespace-nowrap text-lg font-semibold">{formatMoney(Number(l.amount))}</span>
                  <ConfirmRemove action={voidLabourEntry.bind(null, l.id)} label="Remove" />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
