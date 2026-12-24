import { TrendingDown, TrendingUp } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { PriceTrend, Sparkline } from "@/components/price-charts";
import { ShowStripButton } from "@/components/price-ticker";
import { Card, EmptyState, td, th } from "@/components/ui";
import {
  commodityByKey,
  formatChange,
  formatNairaShort,
  formatNairaWhole,
  formatUsd,
  groupOrder,
  pctChange,
  periodLabel,
  sourceLinks,
  unitLabel,
  type Quote,
} from "@/lib/market-catalogue";
import type { HistoryPoint, PriceBoard } from "@/lib/market-prices";
import { NIGERIA, referencePrices, USGS, type ReferencePrice } from "@/lib/reference-prices";
import { cn, formatDate, formatDateTime, formatMoney } from "@/lib/utils";
import { LocalPriceForm, RateForm, RefreshButton } from "./price-forms";

/**
 * One of the minerals no exchange quotes: the yearly world average from the USGS,
 * with Nigeria's official value under it. Laid out like the other price cards.
 */
function ReferenceCard({ r, usdRate }: { r: ReferencePrice; usdRate: number | null }) {
  const values = r.world?.values ?? [];
  const now = values[values.length - 1];
  const before = values[values.length - 2];
  const pct = r.world ? pctChange(now, before) : null;
  const up = pct == null || Math.abs(pct) < 0.05 ? null : pct > 0;
  const year = USGS.years[USGS.years.length - 1];
  return (
    <article className="glass glass-lit flex min-w-0 flex-col rounded-2xl p-4">
      <div className="flex flex-col-reverse items-start gap-1.5">
        <div className="min-w-0 max-w-full">
          <h3 className="font-display truncate text-base font-semibold">{r.name}</h3>
          <p className="truncate text-xs text-muted">{r.also}</p>
        </div>
        <span className="shrink-0 rounded-full bg-muted/10 px-2 py-0.5 text-[11px] font-medium text-muted">{r.world ? `USGS · ${year} average` : "No world price published"}</span>
      </div>
      {r.world ? (
        <>
          <div className="mt-3 flex flex-col gap-1.5">
            <p className="font-display tabular text-2xl font-semibold leading-none">{formatUsd(now)}</p>
            {usdRate ? (
              <p className="font-display tabular text-[1.05rem] font-semibold leading-none text-brand" title={`${formatNairaWhole(now * usdRate)} at ₦${usdRate.toLocaleString("en-NG")} to the dollar`}>
                {formatNairaShort(now * usdRate)}
              </p>
            ) : null}
          </div>
          <p className="mt-1.5 text-xs text-muted">{r.world.unit}</p>
          <Change pct={pct} since={`on ${year - 1}`} className="mt-2" />
          <Sparkline points={values.map((price, i) => ({ period: `${USGS.years[i]}-01-01`, price }))} up={up} className="mt-3" />
          <p className="mt-1 flex justify-between text-[11px] text-muted">
            <span>{USGS.years[0]}</span>
            <span>{year}</span>
          </p>
          <p className="mt-2 text-xs text-muted">{r.world.basis}.</p>
        </>
      ) : (
        <p className="mt-3 text-sm text-muted">The USGS prints no price for it. Use your own local price, and the Nigerian official value here as a floor.</p>
      )}
      <dl className="mt-3 space-y-1 border-t border-line/70 pt-3 text-xs">
        <dt className="font-semibold">Nigeria, official value per tonne</dt>
        {r.nigeria.map((n) => (
          <dd key={n.label} className="flex justify-between gap-3 text-muted">
            <span>{n.label}</span>
            <span className="tabular font-semibold text-ink">{formatNairaWhole(n.perTonne)}</span>
          </dd>
        ))}
      </dl>
    </article>
  );
}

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
  return q.source === "imf" ? `IMF · ${periodLabel(q.period, "imf")} average` : `MetalCharts · ${periodLabel(q.period, "daily")}, indicative`;
}

/** Lowest and highest monthly average in the history we hold. */
function range(history: HistoryPoint[]) {
  if (history.length < 2) return null;
  const prices = history.map((p) => p.price);
  return { low: Math.min(...prices), high: Math.max(...prices) };
}

/** Every mineral's change on the month before as a bar from a centre line: right and green for up, left and red for down. */
function Movers({ quotes }: { quotes: Quote[] }) {
  const rows = quotes.filter((q) => q.changePct != null).sort((a, b) => b.changePct! - a.changePct!);
  if (rows.length === 0) return <p className="px-5 py-8 text-center text-sm text-muted">Shows once two months of prices are in.</p>;
  const most = Math.max(...rows.map((q) => Math.abs(q.changePct!)), 1);
  return (
    <ul className="space-y-1.5 p-5">
      {rows.map((q) => {
        const pct = q.changePct!;
        const width = `${(Math.abs(pct) / most) * 50}%`;
        const flat = Math.abs(pct) < 0.05;
        return (
          <li key={q.key} className="grid grid-cols-[6.5rem_1fr_3.75rem] items-center gap-2 text-sm">
            <span className="truncate">{q.name}</span>
            <span className="relative h-4" aria-hidden="true">
              <span className="absolute inset-y-0 left-1/2 w-px bg-line" />
              {!flat && (
                <span
                  className={cn("absolute inset-y-0.5 rounded-sm", pct > 0 ? "left-1/2 bg-ok" : "right-1/2 bg-danger")}
                  style={{ width, minWidth: 2 }}
                />
              )}
            </span>
            <span className={cn("tabular text-right text-xs font-semibold", flat ? "text-muted" : pct > 0 ? "text-ok" : "text-danger")}>{formatChange(pct)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Where each price sits between its lowest and highest month of the last three years. */
function Ranges({ quotes, history }: { quotes: Quote[]; history: Record<string, HistoryPoint[]> }) {
  const rows = quotes
    .map((q) => ({ q, r: range(history[q.key] ?? []) }))
    .filter((x): x is { q: Quote; r: { low: number; high: number } } => x.r != null && x.r.high > x.r.low)
    .map(({ q, r }) => ({ q, r, at: Math.min(1, Math.max(0, (q.price - r.low) / (r.high - r.low))) }))
    .sort((a, b) => b.at - a.at);
  if (rows.length === 0) return <p className="px-5 py-8 text-center text-sm text-muted">Shows once a few months of prices are in.</p>;
  return (
    <div className="p-5">
      <ul className="space-y-1.5">
        {rows.map(({ q, r, at }) => (
          <li key={q.key} className="grid grid-cols-[6.5rem_1fr_3rem] items-center gap-2 text-sm" title={`${q.name}: low ${formatUsd(r.low)}, now ${formatUsd(q.price)}, high ${formatUsd(r.high)}`}>
            <span className="truncate">{q.name}</span>
            <span className="relative h-4" aria-hidden="true">
              <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-gradient-to-r from-danger/25 via-muted/20 to-ok/30" />
              <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-brand shadow" style={{ left: `${at * 100}%` }} />
            </span>
            <span className="tabular text-right text-xs font-semibold text-muted">{Math.round(at * 100)}%</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 flex justify-between text-xs text-muted">
        <span>0% = its lowest month</span>
        <span>100% = its highest month</span>
      </p>
    </div>
  );
}
function since(q: Quote) {
  return q.source === "imf" ? "on the month before" : "in 24 hours";
}

function QuoteCard({ q, monthly, history, usdRate, big }: { q: Quote; monthly?: Quote; history: HistoryPoint[]; usdRate: number | null; big?: boolean }) {
  const item = commodityByKey.get(q.key)!;
  const up = q.changePct == null || Math.abs(q.changePct) < 0.05 ? null : q.changePct > 0;
  const low = range(history);
  return (
    <article className={cn("glass glass-lit flex min-w-0 flex-col rounded-2xl p-4", big && "sm:p-5")}>
      {/* The small cards are narrow, so their source tag sits above the name, not beside it. */}
      <div className={cn("flex gap-x-2 gap-y-1.5", big ? "items-start justify-between" : "flex-col-reverse items-start")}>
        <div className="min-w-0 max-w-full">
          <h3 className={cn("font-display truncate font-semibold", big ? "text-xl" : "text-base")}>{q.name}</h3>
          <p className="truncate text-xs text-muted">{item.basis}</p>
        </div>
        <span className="shrink-0 rounded-full bg-muted/10 px-2 py-0.5 text-[11px] font-medium text-muted">{when(q)}</span>
      </div>
      {/* The dollar price with the same price in naira: beside it on the two large cards, under it on the small ones, so every card in a row reads the same way. */}
      <div className={cn("mt-3 flex", big ? "flex-wrap items-end gap-x-3 gap-y-1.5" : "flex-col gap-1.5")}>
        <p className={cn("font-display tabular font-semibold leading-none", big ? "text-4xl" : "text-2xl")}>{formatUsd(q.price)}</p>
        {usdRate ? (
          <p
            className={cn("font-display tabular flex items-end gap-3 font-semibold leading-none text-brand", big ? "text-[1.7rem]" : "text-[1.05rem]")}
            title={`${formatNairaWhole(q.price * usdRate)} at ₦${usdRate.toLocaleString("en-NG")} to the dollar`}
          >
            {big && <span aria-hidden="true" className="my-0.5 w-px self-stretch bg-line" />}
            <span>{big ? formatNairaWhole(q.price * usdRate) : formatNairaShort(q.price * usdRate)}</span>
          </p>
        ) : null}
      </div>
      <p className="mt-1.5 text-xs text-muted">{unitLabel(q.unit)}</p>
      <Change pct={q.changePct} since={since(q)} className="mt-2" />
      <Sparkline points={big ? history : history.slice(-24)} up={up} className={cn("mt-3", big && "h-28")} />
      {big && low != null && (
        <p className="mt-2 flex flex-wrap justify-between gap-x-4 text-xs text-muted">
          <span>
            3-year low <span className="tabular font-medium text-ink">{formatUsd(low.low)}</span>
          </span>
          <span>
            3-year high <span className="tabular font-medium text-ink">{formatUsd(low.high)}</span>
          </span>
        </p>
      )}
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
  const anyMonthly = Object.values(board.monthly)[0];
  const monthlyLabel = anyMonthly ? periodLabel(anyMonthly.period, "imf") : "";
  const minerals = board.local.map((l) => ({ id: l.mineralId, name: l.name }));

  return (
    <>
      <PageHeader title="Mineral prices" description={pricesDescription} actions={isManager && board.quotes.length > 0 ? <RefreshButton /> : undefined} />
      {board.quotes.length > 0 && (
        <p className="-mt-3 mb-6 text-sm text-muted">
          {board.usdRate ? (
            <>
              Naira prices use <span className="tabular font-semibold text-ink">₦{board.usdRate.toLocaleString("en-NG")}</span> to the dollar.{" "}
            </>
          ) : (
            <>Prices are in US dollars. Set a dollar rate to see each one in naira too. </>
          )}
          {canEditRate && (
            <a href="#rate" className="font-medium text-brand underline-offset-2 hover:underline">
              {board.usdRate ? "Change the rate" : "Set the rate"}
            </a>
          )}
        </p>
      )}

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
                {/* Columns are chosen so a group fills its rows: no card left on a line by itself. */}
                <div
                  className={cn(
                    "grid gap-4",
                    big
                      ? "sm:grid-cols-2"
                      : cn(
                          "grid-cols-2 [&>*:last-child:nth-child(odd)]:col-span-2 lg:[&>*:last-child:nth-child(odd)]:col-span-1",
                          quotes.length % 5 === 0 ? "lg:grid-cols-5" : quotes.length % 4 === 0 ? "lg:grid-cols-4" : quotes.length % 3 === 0 ? "lg:grid-cols-3" : "lg:grid-cols-4",
                        ),
                  )}
                >
                  {quotes.map((q) => (
                    <QuoteCard key={q.key} q={q} monthly={board.monthly[q.key]} history={history[q.key] ?? []} usdRate={board.usdRate} big={big} />
                  ))}
                </div>
              </section>
            );
          })}

          <section aria-labelledby="group-reference">
            <h2 id="group-reference" className="font-display text-lg font-semibold">
              Tantalum, niobium and mineral sands
            </h2>
            <p className="mb-3 mt-0.5 max-w-3xl text-sm text-muted">
              No exchange quotes these, so nobody publishes a free daily price. These are the official yearly figures: world averages from the U.S. Geological Survey, and the values Nigeria&apos;s mining
              ministry set for royalty in July 2024. Read them as a guide, not as today&apos;s market.
            </p>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-5 [&>*:last-child:nth-child(odd)]:col-span-2 lg:[&>*:last-child:nth-child(odd)]:col-span-1">
              {referencePrices.map((r) => (
                <ReferenceCard key={r.key} r={r} usdRate={board.usdRate} />
              ))}
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="What moved" description={`Change on the month before, ${monthlyLabel}`}>
              <Movers quotes={Object.values(board.monthly)} />
            </Card>
            <Card title="High or low?" description="Where each price sits in its own three-year range">
              <Ranges quotes={Object.values(board.monthly)} history={history} />
            </Card>
          </div>

          <Card title="Trend" description="Monthly average, last three years">
            <PriceTrend history={history} usdRate={board.usdRate} initial="tin" />
          </Card>
        </div>
      )}

      <div className="mt-8 space-y-6">
        <Card title="Local prices" description="What the shed pays and charges, per tonne">
          {board.local.every((l) => l.buy == null && l.sell == null) ? (
            <p className="px-5 py-6 text-sm text-muted">
              None set yet. Set what you actually pay and charge{isManager ? ", using the form below" : ""}, and it shows here and in the moving strip.
            </p>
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

        <Card title="Where these prices come from" description={board.lastFetched ? `Last checked ${formatDateTime(board.lastFetched)}` : undefined}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm">
              <thead>
                <tr className="border-b border-line/70">
                  <th scope="col" className={th}>Source</th>
                  <th scope="col" className={th}>What it gives</th>
                  <th scope="col" className={th}>How often</th>
                  <th scope="col" className={th}>How far to trust it</th>
                </tr>
              </thead>
              <tbody className="align-top">
                <tr className="border-b border-line/50">
                  <th scope="row" className={cn(td, "text-left font-medium")}>
                    <a href={sourceLinks.imf} target="_blank" rel="noreferrer" className="text-brand underline-offset-2 hover:underline">
                      IMF Primary Commodity Prices
                    </a>
                    <span className="mt-0.5 block text-xs font-normal text-muted">International Monetary Fund</span>
                  </th>
                  <td className={td}>The world price of every mineral on this page, as an average for each month.</td>
                  <td className={td}>Monthly, in the first days of the month, for the month before.</td>
                  <td className={td}>
                    <span className="font-semibold text-ok">High.</span> Official figures the IMF publishes for governments and banks. They are averages, so they run a few weeks behind the market.
                  </td>
                </tr>
                {hasDaily || dailyOn ? (
                  <tr className="border-b border-line/50">
                    <th scope="row" className={cn(td, "text-left font-medium")}>
                      <a href={sourceLinks.daily} target="_blank" rel="noreferrer" className="text-brand underline-offset-2 hover:underline">
                        Metal prices by MetalCharts
                      </a>
                      <span className="mt-0.5 block text-xs font-normal text-muted">A commercial price service</span>
                    </th>
                    <td className={td}>Today&apos;s price for some metals. Cards that use it say &quot;indicative&quot;.</td>
                    <td className={td}>A few times a day.</td>
                    <td className={td}>
                      <span className="font-semibold text-warn">Medium.</span> Good for seeing which way a price is moving today. Not an official exchange quote, so check before trading on it.
                    </td>
                  </tr>
                ) : null}
                <tr className="border-b border-line/50">
                  <th scope="row" className={cn(td, "text-left font-medium")}>
                    <a href={USGS.link} target="_blank" rel="noreferrer" className="text-brand underline-offset-2 hover:underline">
                      {USGS.edition}
                    </a>
                    <span className="mt-0.5 block text-xs font-normal text-muted">{USGS.name}</span>
                  </th>
                  <td className={td}>World yearly averages for tantalite, niobium, zircon and ilmenite. It prints no price for monazite.</td>
                  <td className={td}>Once a year, in February. The latest year is its estimate.</td>
                  <td className={td}>
                    <span className="font-semibold text-ok">High, but slow.</span> An official United States government publication. A yearly average can be far from this week&apos;s price.
                  </td>
                </tr>
                <tr className="border-b border-line/50">
                  <th scope="row" className={cn(td, "text-left font-medium")}>
                    <a href={NIGERIA.link} target="_blank" rel="noreferrer" className="text-brand underline-offset-2 hover:underline">
                      Nigeria official values
                    </a>
                    <span className="mt-0.5 block text-xs font-normal text-muted">{NIGERIA.name}</span>
                  </th>
                  <td className={td}>The naira value per tonne the ministry uses to work out royalty on each mineral.</td>
                  <td className={td}>Only when the ministry revises it. These took effect on 4 July 2024.</td>
                  <td className={td}>
                    <span className="font-semibold text-warn">Official, not a market price.</span> Set for royalty, and usually well below what buyers pay. Useful as a floor and for working out royalty.
                  </td>
                </tr>
                <tr className="border-b border-line/50">
                  <th scope="row" className={cn(td, "text-left font-medium")}>
                    Local prices
                    <span className="mt-0.5 block text-xs font-normal text-muted">Entered by your own team</span>
                  </th>
                  <td className={td}>What the shed pays and charges per tonne.</td>
                  <td className={td}>Whenever someone changes them. Each one shows its date.</td>
                  <td className={td}>
                    <span className="font-semibold">Yours.</span> Nobody publishes shed prices for Nigerian ore, so these are as good as the last time they were updated.
                  </td>
                </tr>
                <tr>
                  <th scope="row" className={cn(td, "text-left font-medium")}>
                    Naira figures
                    <span className="mt-0.5 block text-xs font-normal text-muted">World price × your rate</span>
                  </th>
                  <td className={td}>Dollar prices shown in naira.</td>
                  <td className={td}>When you change the rate below.</td>
                  <td className={td}>
                    <span className="font-semibold">Approximate.</span> Not a live exchange rate.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div id="rate" className="scroll-mt-24 space-y-3 border-t border-line/70 p-5 text-sm">
            <RateForm value={board.usdRate} canEdit={canEditRate} />
            <p className="text-muted">
              World prices are for refined metal or standard grades on international markets. Ore and concentrate at a shed sell for less, so read them as a guide to direction, not as your price.
            </p>
            <ShowStripButton />
          </div>
        </Card>
      </div>
    </>
  );
}
