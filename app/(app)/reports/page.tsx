import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Scale, Truck } from "lucide-react";
import { DownloadButton } from "@/components/download-button";
import { ListSearch } from "@/components/list-search";
import { PageHeader } from "@/components/page-header";
import { Button, Card, EmptyState, LoadProblem, StatCard, buttonClass, inputClass } from "@/components/ui";
import { groupLabels, loadReport, resolvePeriod, type LedgerLine } from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";
import { cn, formatDate, formatMoney, formatTonnes } from "@/lib/utils";
import { DateInput } from "@/components/date-input";

export const metadata: Metadata = { title: "Reports" };

const presets = [
  ["month", "This month"],
  ["last-month", "Last month"],
  ["year", "This year"],
  ["all", "All time"],
] as const;

const moneyIn: LedgerLine["group"][] = ["fees", "sales", "other_in"];
const moneyOut: LedgerLine["group"][] = ["ore", "salaries", "wages", "expenses", "other_out"];
const investor: LedgerLine["group"][] = ["investor_in", "investor_payout", "investor_back"];
const barTone: Partial<Record<LedgerLine["group"], string>> = {
  fees: "from-sky-400 to-blue-500",
  sales: "from-emerald-300 to-emerald-500",
  other_in: "from-cyan-300 to-teal-500",
  ore: "from-orange-300 to-orange-500",
  salaries: "from-amber-300 to-amber-500",
  wages: "from-yellow-300 to-orange-400",
  expenses: "from-rose-300 to-rose-500",
  other_out: "from-slate-300 to-slate-500",
};

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ period?: string; from?: string; to?: string }> }) {
  const period = resolvePeriod(await searchParams);
  const r = await loadReport(await createClient(), period);
  const query = period.key === "custom" ? `from=${period.from}&to=${period.to}` : `period=${period.key}`;
  const biggest = Math.max(1, ...[...moneyIn, ...moneyOut].map((g) => r.totals[g]));
  const showInvestors = investor.some((g) => r.totals[g] > 0);

  const Line = ({ group }: { group: LedgerLine["group"] }) => (
    <li className="px-5 py-3">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span>{groupLabels[group]}</span>
        <span className="tabular font-semibold">{formatMoney(r.totals[group])}</span>
      </div>
      <span aria-hidden="true" className="mt-1.5 block h-2 overflow-hidden rounded-full bg-muted/12">
        <span className={cn("block h-full rounded-full bg-gradient-to-r", barTone[group])} style={{ width: `${Math.round((r.totals[group] / biggest) * 100)}%` }} />
      </span>
    </li>
  );

  return (
    <>
      <PageHeader
        title="Reports"
        description={`${period.label}: ${formatDate(period.from === "2000-01-01" ? (r.ledger[0]?.date ?? period.to) : period.from)} to ${formatDate(period.to)}. Counted on the day money actually moved.`}
        actions={
          <>
            <DownloadButton href={`/lots/export?from=${period.from}&to=${period.to}`} filename={`wendish-separation-history-${period.from}-to-${period.to}.csv`} mime="text/csv" className={buttonClass("secondary")}>
              Separation history
            </DownloadButton>
            <DownloadButton href={`/reports/stock?${query}`} filename={`wendish-stock-history-${period.from}-to-${period.to}.csv`} mime="text/csv" className={buttonClass("secondary")}>
              Stock history
            </DownloadButton>
            <DownloadButton href={`/reports/export?${query}`} filename={`wendish-ledger-${period.from}-to-${period.to}.csv`} mime="text/csv" className={buttonClass("secondary")}>
              Money ledger
            </DownloadButton>
          </>
        }
      />

      <div className="mb-6 flex flex-wrap items-end gap-3">
        <nav aria-label="Period" className="glass inline-flex rounded-xl p-1">
          {presets.map(([key, label]) => (
            <Link key={key} href={`/reports?period=${key}`} aria-current={period.key === key ? "page" : undefined} className={cn("rounded-lg px-3.5 py-1.5 text-sm font-medium transition", period.key === key ? "bg-brand text-brand-ink shadow-sm" : "text-muted hover:text-ink")}>
              {label}
            </Link>
          ))}
        </nav>
        <form className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-muted">
            From
            <DateInput name="from" required defaultValue={period.key === "custom" ? period.from : ""} className={cn(inputClass, "mt-0.5 py-1.5")} />
          </label>
          <label className="text-xs text-muted">
            To
            <DateInput name="to" required defaultValue={period.key === "custom" ? period.to : ""} className={cn(inputClass, "mt-0.5 py-1.5")} />
          </label>
          <Button type="submit" variant="secondary" small>
            Show
          </Button>
        </form>
      </div>

      {r.problem ? (
        <LoadProblem error={r.problem} what="reports" />
      ) : (
        <>
          <div className="mb-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard icon={ArrowDownLeft} tone="ok" label="Money in" value={formatMoney(r.income)} hint="Fees, sales and other receipts" href="/payments?show=in#list" />
            <StatCard icon={ArrowUpRight} tone="copper" label="Money out" value={formatMoney(r.costs)} hint="Ore, salaries, labour and expenses" href="/payback" />
            <StatCard icon={Scale} tone={r.operating < 0 ? "danger" : "sky"} label={r.operating < 0 ? "Shortfall" : "Left over"} value={formatMoney(Math.abs(r.operating))} href="/payback" hint={showInvestors ? `${formatMoney(r.afterInvestors)} after investor payouts` : "Money in minus money out"} />
            <StatCard icon={Truck} tone="slate" label="Goods received" value={formatTonnes(r.lots.tonnes * 1000)} href="/lots?show=all" hint={`${r.lots.count} ${r.lots.count === 1 ? "delivery" : "deliveries"}: ${r.lots.customer} from customers, ${r.lots.own} bought by Wendish`} />
          </div>

          <div className="grid items-start gap-6 lg:grid-cols-2">
            <Card title="Money in" actions={<span className="font-display tabular text-lg font-semibold text-ok">{formatMoney(r.income)}</span>}>
              <ul className="divide-y divide-line">
                {moneyIn.map((g) => (
                  <Line key={g} group={g} />
                ))}
              </ul>
            </Card>
            <Card title="Money out" actions={<span className="font-display tabular text-lg font-semibold text-copper">{formatMoney(r.costs)}</span>}>
              <ul className="divide-y divide-line">
                {moneyOut.map((g) => (
                  <Line key={g} group={g} />
                ))}
              </ul>
            </Card>

            {showInvestors && (
              <Card title="Investors" description="Kept apart: this is borrowed money, not income.">
                <ul className="divide-y divide-line">
                  {investor.map((g) => (
                    <li key={g} className="flex items-baseline justify-between gap-3 px-5 py-3 text-sm">
                      <span>{groupLabels[g]}</span>
                      <span className="tabular font-semibold">{formatMoney(r.totals[g])}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            <Card title="Still to settle" description="As things stand today, whatever the dates chosen.">
              <ul className="divide-y divide-line text-sm">
                <li className="flex items-baseline justify-between gap-3 px-5 py-3">
                  <Link href="/invoices?show=in" className="text-brand hover:underline">
                    Owed to Wendish
                  </Link>
                  <span className="tabular font-semibold text-ok">{formatMoney(r.owedToWendish)}</span>
                </li>
                <li className="flex items-baseline justify-between gap-3 px-5 py-3">
                  <Link href="/invoices?show=out" className="text-brand hover:underline">
                    Wendish owes
                  </Link>
                  <span className="tabular font-semibold text-copper">{formatMoney(r.wendishOwes)}</span>
                </li>
              </ul>
            </Card>

            <Card title="Who paid Wendish the most">
              {r.topPayers.length === 0 ? (
                <EmptyState title="No money received in these dates" />
              ) : (
                <ol className="divide-y divide-line text-sm">
                  {r.topPayers.map(([name, amount], i) => (
                    <li key={name} className="flex items-center justify-between gap-3 px-5 py-3">
                      <span className="flex min-w-0 items-center gap-3">
                        <span className="font-display grid size-7 shrink-0 place-items-center rounded-full bg-brand/10 text-xs font-semibold text-brand">{i + 1}</span>
                        <span className="truncate">{name}</span>
                      </span>
                      <span className="tabular font-semibold">{formatMoney(amount)}</span>
                    </li>
                  ))}
                </ol>
              )}
            </Card>

            <Card title="Expenses by type">
              {r.expenseCategories.length === 0 ? (
                <EmptyState title="No expenses in these dates" />
              ) : (
                <ul className="divide-y divide-line text-sm">
                  {r.expenseCategories.map(([name, amount]) => (
                    <li key={name} className="flex items-baseline justify-between gap-3 px-5 py-3">
                      <span>{name}</span>
                      <span className="tabular font-semibold">{formatMoney(amount)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card title="Wendish stock today">
              {r.stock.filter((s) => Number(s.on_hand_kg) > 0).length === 0 ? (
                <EmptyState title="Nothing in stock" />
              ) : (
                <ul className="divide-y divide-line text-sm">
                  {r.stock
                    .filter((s) => Number(s.on_hand_kg) > 0)
                    .map((s) => (
                      <li key={s.mineral_id} className="flex items-baseline justify-between gap-3 px-5 py-3">
                        <span>{s.name}</span>
                        <span className="tabular font-semibold">{formatTonnes(Number(s.on_hand_kg))}</span>
                      </li>
                    ))}
                </ul>
              )}
            </Card>
          </div>

          <Card
            title="Wendish stock in these dates"
            description={`What came into stock and what left it. Customers have ${formatTonnes(r.customerHeld.kg)} in the shed today${r.customerHeld.customers ? ` for ${r.customerHeld.customers} ${r.customerHeld.customers === 1 ? "customer" : "customers"}` : ""}.`}
            className="mt-6"
            actions={
              <Link href="/stock" className="text-sm font-medium text-brand hover:underline">
                Open stock
              </Link>
            }
          >
            {r.stockFlow.length === 0 ? (
              <EmptyState title="No stock moved in these dates" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[40rem] text-sm">
                  <thead className="border-b border-line text-left text-xs text-muted">
                    <tr>
                      <th className="px-5 py-2.5 font-medium">Mineral</th>
                      <th className="px-3 py-2.5 text-right font-medium">Bought</th>
                      <th className="px-3 py-2.5 text-right font-medium">Out of separation</th>
                      <th className="px-3 py-2.5 text-right font-medium">Into separation</th>
                      <th className="px-3 py-2.5 text-right font-medium">Sold</th>
                      <th className="px-3 py-2.5 text-right font-medium">Adjusted</th>
                      <th className="px-5 py-2.5 text-right font-medium">Change</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {r.stockFlow.map((f) => {
                      const net = f.bought + f.fromSeparation - f.intoSeparation - f.sold + f.adjusted;
                      const show = (kg: number) => (kg ? formatTonnes(kg) : "—");
                      return (
                        <tr key={f.name}>
                          <td className="px-5 py-3 font-medium">{f.name}</td>
                          <td className="tabular px-3 py-3 text-right">{show(f.bought)}</td>
                          <td className="tabular px-3 py-3 text-right">{show(f.fromSeparation)}</td>
                          <td className="tabular px-3 py-3 text-right">{show(f.intoSeparation)}</td>
                          <td className="tabular px-3 py-3 text-right">{show(f.sold)}</td>
                          <td className="tabular px-3 py-3 text-right">{f.adjusted ? `${f.adjusted > 0 ? "+" : "−"}${formatTonnes(Math.abs(f.adjusted))}` : "—"}</td>
                          <td className={cn("tabular px-5 py-3 text-right font-semibold", net < 0 ? "text-danger" : "text-ok")}>
                            {net > 0 ? "+" : net < 0 ? "−" : ""}
                            {formatTonnes(Math.abs(net))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <h2 className="font-display mt-10 text-xl font-semibold">Every naira in these dates</h2>
          <p className="mb-3 text-sm text-muted">Payments, salaries, daily labour and expenses in one list. Search it here, or download it for Excel.</p>
          <ListSearch placeholder="Search by name, receipt, type, date or amount" />
          <Card>
            {r.ledger.length === 0 ? (
              <EmptyState title="No money moved in these dates" />
            ) : (
              <div className="max-h-[32rem] overflow-auto">
                <table className="w-full min-w-[44rem] text-sm">
                  <thead className="sticky top-0 bg-surface text-left text-xs text-muted">
                    <tr>
                      <th className="px-5 py-2.5 font-medium">Date</th>
                      <th className="px-3 py-2.5 font-medium">Type</th>
                      <th className="px-3 py-2.5 font-medium">Name and details</th>
                      <th className="px-3 py-2.5 font-medium">Receipt / document</th>
                      <th className="px-5 py-2.5 text-right font-medium">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {[...r.ledger].reverse().slice(0, 1000).map((l, i) => (
                      <tr key={i} data-row>
                        <td className="whitespace-nowrap px-5 py-2.5">{formatDate(l.date)}</td>
                        <td className="px-3 py-2.5">{l.type}</td>
                        <td className="px-3 py-2.5">
                          {l.name}
                          {l.detail ? <span className="text-muted">{l.name ? ", " : ""}{l.detail}</span> : null}
                        </td>
                        <td className="px-3 py-2.5 text-muted">{l.document}</td>
                        <td className={cn("tabular whitespace-nowrap px-5 py-2.5 text-right font-semibold", l.direction === "in" ? "text-ok" : "")}>
                          {l.direction === "in" ? "+" : "-"}
                          {formatMoney(l.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </>
  );
}
