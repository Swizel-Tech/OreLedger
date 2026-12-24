import { TrendingDown, TrendingUp } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { PriceTrend, Sparkline } from "@/components/price-charts";
import { ShowStripButton } from "@/components/price-ticker";
import { Card, EmptyState, td, th } from "@/components/ui";
import {
  commodityByKey,
  formatChange,
  formatNairaWhole,
  formatUsd,
  groupOrder,
  periodLabel,
  sourceLinks,
  unitLabel,
  type Quote,
} from "@/lib/market-catalogue";
import type { HistoryPoint, PriceBoard } from "@/lib/market-prices";
import { cn, formatDate, formatDateTime, formatMoney } from "@/lib/utils";
import { LocalPriceForm, RateForm, RefreshButton } from "./price-forms";

export const pricesDescription = "World prices for the minerals that matter to the shed, with your own local buying and selling prices beside them.";

/** Up, down or flat, with the percentage. Never colour alone: the arrow and the sign say it too. */
function Change({ pct, since, className }: { pct: number | null; since?: string; className?: string }) {
  if (pct == null) return <span className={cn("text-xs text-muted", className)}>No earlier price yet</span>;
  const flat = Math.abs(pct) < 0.05;
  const Arrow = pct < 0 ? TrendingDown : TrendingUp;
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-x-1 text-sm", className)}>
      <span className={cn("tabular inline-flex items-center gap-1 font-semibold", flat ? "text-muted" : pct > 0 ? "text-ok" : "text-danger")}>
        {!flat && <Arrow className="size-4" aria-hidden="true" />}
        {formatChange(pct)}
      </span>
      {since && <span className="text-xs text-muted">{since}</span>}
    </span>
  );
}

function when(q: Quote) {
  return q.source === "imf" ? `${periodLabel(q.period, "imf")} average` : `${periodLabel(q.period, "daily")}, indicative`;
}
function since(q: Quote) {
  return q.source === "imf" ? "on the month before" : "in 24 hours";
}

function QuoteCard({ q, monthly, history, usdRate, big }: { q: Quote; monthly?: Quote; history: HistoryPoint[]; usdRate: number | null; big?: boolean }) {
  const item = commodityByKey.get(q.key)!;
  const up = q.changePct == null || Math.abs(q.changePct) < 0.05 ? null : q.changePct > 0;
  return (
    <article className={cn("glass glass-lit flex min-w-0 flex-col rounded-2xl p-4", big && "sm:p-5")}>
      {/* Two cards share a phone's width, so there the date tag sits above the name, not beside it. */}
      <div className={cn("flex gap-x-2 gap-y-1.5", big ? "items-start justify-between" : "flex-col-reverse items-start sm:flex-row sm:justify-between")}>
        <div className="min-w-0 max-w-full">
          <h3 className={cn("font-display truncate font-semibold", big ? "text-xl" : "text-base")}>{q.name}</h3>
          <p className="truncate text-xs text-muted">{item.basis}</p>
        </div>
        <span className="shrink-0 rounded-full bg-muted/10 px-2 py-0.5 text-[11px] font-medium text-muted">{when(q)}</span>
      </div>
      <p className={cn("font-display tabular mt-3 font-semibold leading-none", big ? "text-4xl" : "text-2xl")}>{formatUsd(q.price)}</p>
      <p className="mt-1 text-xs text-muted">
        {unitLabel(q.unit)}
        {usdRate ? <span className="tabular"> · about {formatNairaWhole(q.price * usdRate)}</span> : null}
      </p>
      <Change pct={q.changePct} since={since(q)} className="mt-2" />
      <Sparkline points={history.slice(-24)} up={up} className="mt-3" />
      {q.source === "daily" && monthly && (
        <p className="mt-2 text-xs text-muted">
          IMF average for {periodLabel(monthly.period, "imf")}: <span className="tabular font-medium text-ink">{formatUsd(monthly.price)}</span>
        </p>
      )}
    </article>
  );
}

/** The Prices page itself. It only draws what it is given, so it can be shown with any figures. */
export function PricesView({
  board,
  history,
  isManager,
  canEditRate,
  dailyOn,
  today,
}: {
  board: Extract<PriceBoard, { ready: true }>;
  history: Record<string, HistoryPoint[]>;
  /** Owner and admins: can refresh and set local prices. */
  isManager: boolean;
  canEditRate: boolean;
  /** A key for the daily service is set, whether or not it has sent anything yet. */
  dailyOn: boolean;
  today: string;
}) {
  const hasDaily = board.quotes.some((q) => q.source === "daily");
  const minerals = board.local.map((l) => ({ id: l.mineralId, name: l.name }));

  return (
    <>
      <PageHeader title="Mineral prices" description={pricesDescription} actions={isManager && board.quotes.length > 0 ? <RefreshButton /> : undefined} />

      {board.quotes.length === 0 ? (
        <Card>
          <EmptyState title="No world prices yet">
            {isManager ? (
              <div className="space-y-4">
                <p>Bring in the latest prices from the IMF. After this first time they keep themselves up to date.</p>
                <RefreshButton label="Get prices now" primary />
              </div>
            ) : (
              <p>They will show here once the owner or an administrator opens this page.</p>
            )}
          </EmptyState>
        </Card>
      ) : (
        <div className="space-y-8">
          {groupOrder.map((group) => {
            const quotes = board.quotes.filter((q) => commodityByKey.get(q.key)?.group === group);
            if (quotes.length === 0) return null;
            const big = group === "Shed minerals";
            return (
              <section key={group} aria-labelledby={`group-${group}`}>
                <h2 id={`group-${group}`} className="font-display mb-3 text-lg font-semibold">
                  {group}
                </h2>
                <div className={cn("grid gap-4", big ? "sm:grid-cols-2" : "grid-cols-2 lg:grid-cols-4")}>
                  {quotes.map((q) => (
                    <QuoteCard key={q.key} q={q} monthly={board.monthly[q.key]} history={history[q.key] ?? []} usdRate={board.usdRate} big={big} />
                  ))}
                </div>
              </section>
            );
          })}

          <Card title="Trend" description="Monthly average, last three years">
            <PriceTrend history={history} usdRate={board.usdRate} initial="tin" />
          </Card>
        </div>
      )}

      <div className="mt-8 space-y-6">
        <Card title="Local prices" description="What the shed pays and charges, per tonne">
          {board.local.every((l) => l.buy == null && l.sell == null) ? (
            <EmptyState title="No local prices set">
              World prices are for refined metal on international markets. Set what you actually pay and charge here{isManager ? ", using the form below" : ""}, and it
              shows on this page and in the moving strip.
            </EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[36rem]">
                <thead>
                  <tr className="border-b border-line/70">
                    <th scope="col" className={th}>Mineral</th>
                    <th scope="col" className={cn(th, "text-right")}>We buy at</th>
                    <th scope="col" className={cn(th, "text-right")}>We sell at</th>
                    <th scope="col" className={th}>Set on</th>
                  </tr>
                </thead>
                <tbody>
                  {board.local
                    .filter((l) => l.buy != null || l.sell != null)
                    .map((l) => (
                      <tr key={l.mineralId} className="border-b border-line/50 last:border-0">
                        <th scope="row" className={cn(td, "text-left font-medium")}>{l.name}</th>
                        {(["buy", "sell"] as const).map((side) => {
                          const price = l[side];
                          const pct = side === "buy" ? l.buyChangePct : l.sellChangePct;
                          return (
                            <td key={side} className={cn(td, "text-right")}>
                              {price == null ? (
                                <span className="text-muted">—</span>
                              ) : (
                                <>
                                  <span className="tabular font-semibold">{formatMoney(price)}</span>
                                  {pct != null && <Change pct={pct} className="ml-2 text-xs" />}
                                </>
                              )}
                            </td>
                          );
                        })}
                        <td className={cn(td, "text-muted")}>{formatDate(l.updated)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {isManager && minerals.length > 0 && <LocalPriceForm minerals={minerals} today={today} />}

        <Card title="About these prices">
          <div className="space-y-4 p-5 text-sm">
            <RateForm value={board.usdRate} canEdit={canEditRate} />
            <ul className="list-disc space-y-1.5 pl-5 text-muted">
              <li>
                Monthly averages are from the{" "}
                <a href={sourceLinks.imf} target="_blank" rel="noreferrer" className="font-medium text-brand underline-offset-2 hover:underline">
                  IMF Primary Commodity Prices
                </a>
                , published in the first days of each month for the month before.
              </li>
              {hasDaily || dailyOn ? (
                <li>
                  Daily figures are indicative.{" "}
                  <a href={sourceLinks.daily} target="_blank" rel="noreferrer" className="font-medium text-brand underline-offset-2 hover:underline">
                    Metal prices by MetalCharts
                  </a>
                  .
                </li>
              ) : null}
              <li>World prices are for refined metal or standard grades on international markets. Ore and concentrate at a shed sell for less, so use them as a guide to direction, not as your price.</li>
              <li>The naira figures use the rate above, not a live exchange rate.</li>
              {board.lastFetched && <li>Last checked {formatDateTime(board.lastFetched)}.</li>}
            </ul>
            <ShowStripButton />
          </div>
        </Card>
      </div>
    </>
  );
}
