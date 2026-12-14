import type { Metadata } from "next";
import Link from "next/link";
import { Boxes, Building2, Receipt } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { MonthBars, PaybackLine } from "@/components/payback-charts";
import { Card, td, th } from "@/components/ui";
import { inLabels, loadPayback, outLabels } from "@/lib/payback";
import { createClient } from "@/lib/supabase/server";
import { cn, formatDate, formatMoney, todayISO } from "@/lib/utils";
import { CapitalForm, CountingFromForm, RemoveCapital } from "./capital-form";

export const metadata: Metadata = { title: "Payback" };

export default async function PaybackPage() {
  const supabase = await createClient();
  const d = await loadPayback(supabase);
  const today = todayISO();

  if (!d.ready) {
    return (
      <>
        <PageHeader title="Payback" description="Capital spent against money coming in, until Wendish is in profit." />
        <p className="rounded-2xl border border-warn/30 bg-warn/8 px-5 py-4 text-sm">
          Needs the latest database update. Run <code className="font-mono">supabase/migrations/20261214000000_payback.sql</code> in the Supabase SQL editor, then reload.
        </p>
      </>
    );
  }

  const inProfit = d.gap <= 0;
  // Money in covers the spending since first; whatever is left over pays back the CapEx.
  const capexBack = Math.min(Math.max(d.received - d.spentRunning, 0), d.capitalTotal);
  const capexLeft = d.capitalTotal - capexBack;
  const capexPct = d.capitalTotal > 0 ? (capexBack / d.capitalTotal) * 100 : 0;

  return (
    <>
      <PageHeader
        title="Payback"
        description="The capital put into the shed, plus every naira spent since, against money coming in. It keeps counting after break-even."
      />

      {/* Where it stands. */}
      <section className="side-glass relative overflow-hidden rounded-3xl border border-white/10 p-5 text-side-ink shadow-xl shadow-brand/25 sm:p-7">
        <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-24 size-64 rounded-full bg-leaf/20 blur-3xl" />
        {/* CapEx on its own, expenditure since beside it. */}
        <div className="relative grid gap-4 lg:grid-cols-[1.35fr_1fr]">
          <div className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.06] p-4 sm:p-5">
            <p className="flex items-center gap-2 text-sm font-medium text-side-muted">
              <Building2 className="size-4" aria-hidden="true" /> Capital expenditure (CapEx)
            </p>
            <p className="font-display tabular mt-2 text-[1.85rem] font-semibold leading-none tracking-tight text-white sm:text-5xl">{formatMoney(d.capitalTotal)}</p>
            <p className="mt-1.5 text-xs text-side-muted">Land, machines and setup</p>
            <div className="mt-5 flex h-2.5 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`${Math.round(capexPct)}% of CapEx recovered`}>
              <span className="h-full rounded-full bg-gradient-to-r from-highlight to-leaf" style={{ width: `${Math.max(capexPct, capexBack > 0 ? 1 : 0)}%` }} />
            </div>
            <p className="mt-2 flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm">
              <span className="text-white">
                {formatMoney(capexBack)} recovered <span className="text-side-muted">({capexPct.toLocaleString("en-NG", { maximumFractionDigits: 1 })}%)</span>
              </span>
              <span className="text-side-muted">{capexLeft > 0 ? `${formatMoney(capexLeft)} to go` : "Fully recovered"}</span>
            </p>
          </div>

          <div className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:p-5">
            <p className="flex items-center gap-2 text-sm font-medium text-side-muted">
              <Receipt className="size-4" aria-hidden="true" /> Expenditure since
            </p>
            <p className="font-display tabular mt-2 text-2xl font-semibold leading-none text-white sm:text-3xl">{formatMoney(d.spentRunning)}</p>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-side-muted">Goods purchases</dt>
                <dd className="tabular font-semibold text-white">{formatMoney(d.purchases)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-side-muted">Running costs</dt>
                <dd className="tabular font-semibold text-white">{formatMoney(d.running)}</dd>
              </div>
            </dl>
          </div>
        </div>

        <div className="relative mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3">
            <p className="text-xs text-side-muted">Money in</p>
            <p className="font-display tabular mt-1 text-xl font-semibold text-leaf-soft">{formatMoney(d.received)}</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3">
            <p className="text-xs text-side-muted">{inProfit ? `In profit${d.brokeEven ? ` since ${formatDate(d.brokeEven)}` : ""}` : "Still to recover overall"}</p>
            <p className={cn("font-display tabular mt-1 text-xl font-semibold", inProfit ? "text-leaf-soft" : "text-white")}>{formatMoney(Math.abs(d.gap))}</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3">
            <p className="text-xs text-side-muted">{inProfit ? "Average a month" : "Payback at this pace"}</p>
            <p className="font-display mt-1 text-xl font-semibold text-white">
              {inProfit ? formatMoney(d.pace) : d.paybackMonth ?? <span className="text-sm font-medium text-side-muted">Not yet: spending is ahead of income</span>}
            </p>
          </div>
        </div>
        <p className="relative mt-3 flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs text-side-muted">
          <span>Money in pays for expenditure first; what is left over recovers the CapEx.</span>
          <span>{d.countingFrom ? `Counting from ${formatDate(d.countingFrom)}` : "Counting from the first record"}</span>
        </p>

        {d.stockAtCost > 0 && (
          <Link
            href="/stock"
            className="relative mt-5 flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 text-sm transition hover:bg-white/10"
          >
            <Boxes className="size-4 shrink-0 text-highlight" aria-hidden="true" />
            <span className="min-w-0 flex-1 text-white">
              Goods bought and still in stock <span className="text-side-muted">· not counted as money in until sold</span>
            </span>
            <span className="font-display tabular shrink-0 font-semibold text-white">{formatMoney(d.stockAtCost)}</span>
          </Link>
        )}
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card title="Running totals" description="Where the green line meets the blue one, Wendish has its money back" className="lg:col-span-2">
          <div className="p-4 sm:p-5">
            <PaybackLine points={d.points} />
          </div>
        </Card>

        <Card title="Where the money went and came from">
          <div className="space-y-5 p-5 text-sm">
            <div>
              <p className="flex justify-between font-semibold">
                <span>Spent</span>
                <span className="tabular">{formatMoney(d.spent)}</span>
              </p>
              <ul className="mt-2 space-y-1.5">
                <Row label="Capital (land, machines, setup)" value={d.capitalTotal} total={d.spent} tone="spent" />
                {d.outBy
                  .filter(([g]) => g === "ore")
                  .map(([g, v]) => (
                    <Row key={g} label={outLabels[g] ?? g} value={v} total={d.spent} tone="spent" />
                  ))}
              </ul>
              {d.running > 0 && (
                <>
                  <p className="mt-4 flex justify-between text-xs font-semibold text-muted">
                    <span>Running costs</span>
                    <span className="tabular">{formatMoney(d.running)}</span>
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {d.outBy
                      .filter(([g]) => g !== "ore")
                      .map(([g, v]) => (
                        <Row key={g} label={outLabels[g] ?? g} value={v} total={d.spent} tone="spent" />
                      ))}
                  </ul>
                </>
              )}
            </div>
            <div>
              <p className="flex justify-between font-semibold">
                <span>Money in</span>
                <span className="tabular">{formatMoney(d.received)}</span>
              </p>
              {d.inBy.length === 0 ? (
                <p className="mt-2 text-muted">Nothing yet. Separation fees and sales show here as they are paid.</p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {d.inBy.map(([g, v]) => (
                    <Row key={g} label={inLabels[g] ?? g} value={v} total={d.received} tone="in" />
                  ))}
                </ul>
              )}
            </div>
            <p className="text-xs text-muted">Investor money paid in or handed back isn&apos;t counted: it&apos;s funding, not earnings.</p>
          </div>
        </Card>
      </div>

      <Card title="Month by month" description={`This month: ${formatMoney(d.thisMonth.received)} in, ${formatMoney(d.thisMonth.spent)} out`} className="mt-5">
        <div className="p-4 sm:p-5">
          <MonthBars months={d.months} />
        </div>
        <div className="overflow-x-auto border-t border-line">
          <table className="w-full min-w-[34rem]">
            <thead className="border-b border-line">
              <tr>
                <th className={th}>Month</th>
                <th className={`${th} text-right`}>Money in</th>
                <th className={`${th} text-right`}>Money out</th>
                <th className={`${th} text-right`}>Capital</th>
                <th className={`${th} text-right`}>Ahead / short</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {[...d.months].reverse().map((m) => {
                const net = m.received - m.spent;
                return (
                  <tr key={m.month}>
                    <td className={td}>{m.label}</td>
                    <td className={`${td} tabular text-right`}>{formatMoney(m.received)}</td>
                    <td className={`${td} tabular text-right`}>{formatMoney(m.spent)}</td>
                    <td className={`${td} tabular text-right text-muted`}>{m.capital ? formatMoney(m.capital) : "—"}</td>
                    <td className={cn(td, "tabular text-right font-semibold", net >= 0 ? "text-ok" : "text-danger")}>
                      {net >= 0 ? "+" : "−"}
                      {formatMoney(Math.abs(net))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Capital spent" description="Set-up and big one-off spending. Running costs come in from Expenses, wages and purchases on their own." className="mt-5">
        <ul className="divide-y divide-line">
          {d.capital.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand">
                <Building2 className="size-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{c.description}</span>
                <span className="block text-xs text-muted">
                  {formatDate(c.spent_on)}
                  {c.notes ? ` · ${c.notes}` : ""}
                </span>
              </span>
              <span className="font-display tabular shrink-0 font-semibold">{formatMoney(c.amount)}</span>
              <RemoveCapital id={c.id} label={c.description} />
            </li>
          ))}
          {d.capital.length === 0 && <li className="px-5 py-6 text-sm text-muted">No capital recorded yet.</li>}
        </ul>
        <div className="border-t border-line p-5">
          <CountingFromForm value={d.countingFrom} today={today} />
        </div>
      </Card>

      <div className="mt-5">
        <CapitalForm today={today} />
      </div>
    </>
  );
}

function Row({ label, value, total, tone }: { label: string; value: number; total: number; tone: "spent" | "in" }) {
  const share = total > 0 ? (value / total) * 100 : 0;
  return (
    <li>
      <span className="flex justify-between gap-3">
        <span className="text-muted">{label}</span>
        <span className="tabular font-medium">{formatMoney(value)}</span>
      </span>
      <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-surface-2">
        <span className={cn("block h-full rounded-full", tone === "spent" ? "bg-[var(--chart-spent)]" : "bg-[var(--chart-in)]")} style={{ width: `${Math.max(share, value > 0 ? 1 : 0)}%` }} />
      </span>
    </li>
  );
}
