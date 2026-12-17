import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, ChevronRight, HandCoins, Plus, TrendingUp, Users } from "lucide-react";
import { ListSearch } from "@/components/list-search";
import { PageHeader } from "@/components/page-header";
import { Badge, Card, EmptyState, LinkButton, LoadProblem, StatCard } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { investmentState } from "@/lib/investments";
import { returnTerms, type InvestmentSummary } from "@/lib/types";
import { cn, formatDate, formatMoney, todayISO } from "@/lib/utils";

export const metadata: Metadata = { title: "Investors" };

export default async function InvestorsPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("investment_summary").select("*").order("created_at", { ascending: false }).limit(300);
  const all = (data ?? []) as InvestmentSummary[];
  const live = all.filter((i) => !i.voided_at);
  const today = todayISO();

  const held = live.reduce((sum, i) => sum + Number(i.paid_in) - Number(i.principal_back), 0);
  const dueNow = live.reduce((sum, i) => sum + Math.max(0, Number(i.due_now)), 0);
  const paidOut = live.reduce((sum, i) => sum + Number(i.payouts_paid), 0);
  const people = new Set(live.filter((i) => i.status !== "closed").map((i) => i.investor_id)).size;

  return (
    <>
      <PageHeader
        title="Investors"
        description="Money investors have put in, what each agreement pays, and what is due."
        actions={
          !error && (
            <LinkButton href="/investors/new">
              <Plus className="size-4" aria-hidden="true" /> New investment
            </LinkButton>
          )
        }
      />

      {error ? (
        <LoadProblem error={error} what="investors" />
      ) : (
        <>
          <div className="mb-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard icon={HandCoins} tone="plum" label="Investor money held" value={formatMoney(held)} hint="Paid in and not yet handed back" href="#list" />
            <StatCard icon={CalendarClock} tone={dueNow > 0 ? "danger" : "ok"} label="Payouts due now" value={formatMoney(dueNow)} hint={dueNow > 0 ? "Their date has passed" : "Nothing overdue"} href="#list" />
            <StatCard icon={TrendingUp} tone="brass" label="Paid to investors" value={formatMoney(paidOut)} hint="All payouts so far" href="/payments?show=out#list" />
            <StatCard icon={Users} tone="sky" label="Active investors" value={String(people)} unit={people === 1 ? "person" : "people"} href="/parties" hint={`${live.length} ${live.length === 1 ? "agreement" : "agreements"} in all`} />
          </div>

          <ListSearch placeholder="Search by number, investor, purpose or status" />

          <Card id="list">
            {all.length === 0 ? (
              <EmptyState title="No investments yet">
                <span className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-plum/12 text-plum">
                  <HandCoins className="size-6" aria-hidden="true" />
                </span>
                Record the first one with New investment. The investor gets an invoice, and the payout dates are worked out for you.
              </EmptyState>
            ) : (
              <ul className="divide-y divide-line">
                {all.map((i) => {
                  const state = investmentState(i, today);
                  const pct = Number(i.payouts_total) > 0 ? Math.min(100, Math.round((Number(i.payouts_paid) / Number(i.payouts_total)) * 100)) : 0;
                  return (
                    <li key={i.id} data-row>
                      <Link href={`/investors/${i.id}`} className={cn("flex items-center gap-4 px-5 py-4 transition hover:bg-brand/5", i.voided_at && "opacity-60")}>
                        <span aria-hidden="true" className="gloss font-display grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-fuchsia-300 to-purple-600 text-lg font-semibold text-white shadow-sm">
                          {i.investor_name.charAt(0).toUpperCase()}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-[15px] font-semibold">{i.investor_name}</span>
                            <Badge tone={state.tone}>{state.label}</Badge>
                          </span>
                          <span className="block truncate text-xs text-muted">
                            {i.investment_no}, from {formatDate(i.start_date)}
                            {i.end_date ? ` to ${formatDate(i.end_date)}` : ""}. {returnTerms(i)}
                          </span>
                          {Number(i.payouts_total) > 0 && (
                            <span aria-hidden="true" className="mt-2 block h-1.5 max-w-xs overflow-hidden rounded-full bg-muted/15">
                              <span className="block h-full rounded-full bg-gradient-to-r from-highlight to-leaf" style={{ width: `${pct}%` }} />
                            </span>
                          )}
                        </span>
                        <span className="text-right">
                          <span className="font-display tabular block text-lg font-semibold">{formatMoney(Number(i.amount))}</span>
                          <span className="block text-xs text-muted">{i.next_due && !i.voided_at ? `Next payout ${formatDate(i.next_due)}` : "No payout pending"}</span>
                        </span>
                        <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </>
      )}
    </>
  );
}
