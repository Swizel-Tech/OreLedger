import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  commodities,
  commodityByKey,
  formatNairaWhole,
  formatUsd,
  pctChange,
  periodLabel,
  unitShort,
  type PriceSource,
  type PriceUnit,
  type Quote,
  type TickerItem,
} from "@/lib/market-catalogue";
import { referencePrices, USGS } from "@/lib/reference-prices";
import { todayISO } from "@/lib/utils";

type Row = { commodity: string; source: PriceSource; period: string; price: number; currency: string; unit: string | null; change_pct: number | null };

// ---------------------------------------------------------------------------
// Fetching from the sources
// ---------------------------------------------------------------------------

const IMF_BASE = "https://api.imf.org/external/sdmx/2.1/data/IMF.RES,PCPS";
const DAILY_URL = "https://api.metalcharts.org/v1/prices";
const AGENT = "OreLedger/1.0 (mineral price board)";

type SdmxValue = { id: string };
type SdmxJson = {
  dataSets?: { series?: Record<string, { observations?: Record<string, (string | number | null)[]> }> }[];
  structure?: { dimensions?: { series?: { id: string; values: SdmxValue[] }[]; observation?: { id: string; values: SdmxValue[] }[] } };
};

/**
 * Reads an IMF SDMX-JSON reply into rows. Series keys look like "0:3:0:0", one
 * position per dimension; observation keys index into the list of months ("2026-M11").
 */
export function parseImf(json: SdmxJson): Row[] {
  const seriesDims = json.structure?.dimensions?.series ?? [];
  const months = json.structure?.dimensions?.observation?.[0]?.values ?? [];
  const indicatorAt = seriesDims.findIndex((d) => d.id === "INDICATOR");
  if (indicatorAt < 0) return [];
  const byCode = new Map(commodities.map((c) => [c.imf, c]));
  const rows: Row[] = [];
  for (const [key, series] of Object.entries(json.dataSets?.[0]?.series ?? {})) {
    const code = seriesDims[indicatorAt].values[Number(key.split(":")[indicatorAt])]?.id;
    const item = code ? byCode.get(code) : undefined;
    if (!item) continue;
    for (const [at, obs] of Object.entries(series.observations ?? {})) {
      const month = /^(\d{4})-M(\d{2})$/.exec(months[Number(at)]?.id ?? "");
      const price = Number(obs?.[0]);
      if (!month || obs?.[0] == null || !Number.isFinite(price) || price < 0) continue;
      rows.push({ commodity: item.key, source: "imf", period: `${month[1]}-${month[2]}-01`, price, currency: "USD", unit: item.unit, change_pct: null });
    }
  }
  return rows;
}

async function fetchImf(fromMonth: string): Promise<Row[]> {
  const codes = commodities.map((c) => c.imf).join("+");
  const res = await fetch(`${IMF_BASE}/G001.${codes}.USD.M?startPeriod=${fromMonth}`, {
    headers: { Accept: "application/json", "User-Agent": AGENT },
    cache: "no-store",
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`The IMF answered ${res.status}`);
  const rows = parseImf((await res.json()) as SdmxJson);
  if (rows.length === 0) throw new Error("The IMF sent no prices");
  return rows;
}

/** How many of the quoted unit make one of ours. null = cannot be compared. */
function unitFactor(from: string, to: PriceUnit): number | null {
  const f = from.toLowerCase();
  if (to === "t") return f === "mt" || f === "t" || f === "tonne" ? 1 : f === "kg" ? 1000 : f === "lb" ? 2204.62262 : null;
  if (to === "toz") return f === "toz" || f === "oz" ? 1 : null;
  return f === "lb" ? 1 : f === "kg" ? 1 / 2.20462262 : null;
}

type DailyQuote = { symbol?: string; price?: number; changePercent24h?: number | null; timestamp?: string; currency?: string; unit?: string; stale?: boolean };

/** Reads a MetalCharts /v1/prices reply. Quotes in another currency, or a unit we cannot convert, are left out. */
export function parseDaily(json: unknown): Row[] {
  const data = (json as { data?: unknown })?.data;
  const quotes: DailyQuote[] = Array.isArray(data)
    ? (data as DailyQuote[])
    : data && typeof data === "object"
      ? Object.entries(data as Record<string, DailyQuote>).map(([symbol, q]) => ({ symbol, ...q }))
      : [];
  const bySymbol = new Map(commodities.filter((c) => c.daily).map((c) => [c.daily!, c]));
  const rows: Row[] = [];
  for (const q of quotes) {
    const item = q.symbol ? bySymbol.get(q.symbol.toUpperCase()) : undefined;
    if (!item || !item.unit || q.stale || typeof q.price !== "number" || !(q.price > 0)) continue;
    if ((q.currency ?? "USD").toUpperCase() !== "USD") continue;
    const factor = unitFactor(q.unit ?? "", item.unit);
    if (factor == null) continue;
    const when = q.timestamp ? new Date(q.timestamp) : new Date();
    if (Number.isNaN(when.getTime())) continue;
    rows.push({
      commodity: item.key,
      source: "daily",
      period: when.toISOString().slice(0, 10),
      price: q.price * factor,
      currency: "USD",
      unit: item.unit,
      change_pct: typeof q.changePercent24h === "number" ? q.changePercent24h : null,
    });
  }
  return rows;
}

export function dailyConfigured() {
  return Boolean(process.env.METALCHARTS_API_KEY);
}

async function fetchDaily(): Promise<Row[]> {
  const res = await fetch(DAILY_URL, {
    headers: { Authorization: `Bearer ${process.env.METALCHARTS_API_KEY}`, Accept: "application/json", "User-Agent": AGENT },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`MetalCharts answered ${res.status}`);
  const rows = parseDaily(await res.json());
  if (rows.length === 0) throw new Error("MetalCharts sent no usable prices");
  return rows;
}

// ---------------------------------------------------------------------------
// Saving
// ---------------------------------------------------------------------------

export type RefreshResult = { imf: { saved: number; error?: string } | null; daily: { saved: number; error?: string } | null };

const HOUR = 3_600_000;
/** The IMF publishes once a month, so once a day is plenty. The daily service allows 200 calls a month: three a day stays well inside it. */
const IMF_EVERY = 20 * HOUR;
const DAILY_EVERY = 8 * HOUR;
/** Even "Refresh now" does not call the daily service more often than this. */
const DAILY_FLOOR = HOUR / 2;

function monthsAgo(n: number) {
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - n);
  return d.toISOString().slice(0, 7);
}

/**
 * Brings in new prices from each source that is due, and saves them. Safe to
 * call often: a source that was read recently is skipped. `force` is the
 * "Refresh now" button. The client needs manager rights (or the secret key).
 */
export async function refreshPrices(db: SupabaseClient, force = false): Promise<RefreshResult> {
  const seen = await db.from("market_price_board").select("source, fetched_at");
  if (seen.error) throw new Error(seen.error.message);
  const last = (source: PriceSource) =>
    Math.max(0, ...(seen.data ?? []).filter((r) => r.source === source).map((r) => new Date(r.fetched_at as string).getTime()));
  const now = Date.now();
  const stamp = new Date().toISOString();
  const result: RefreshResult = { imf: null, daily: null };

  const save = async (rows: Row[]) => {
    const { error } = await db.from("market_prices").upsert(rows.map((r) => ({ ...r, fetched_at: stamp })), { onConflict: "commodity,source,period" });
    if (error) throw new Error(error.message);
    return rows.length;
  };

  if (force || now - last("imf") > IMF_EVERY) {
    try {
      // First time: three years of history for the charts. After that, the last few months (the IMF revises recent ones).
      result.imf = { saved: await save(await fetchImf(monthsAgo(last("imf") ? 4 : 36))) };
    } catch (e) {
      result.imf = { saved: 0, error: e instanceof Error ? e.message : "Could not reach the IMF" };
    }
  }

  if (dailyConfigured() && now - last("daily") > (force ? DAILY_FLOOR : DAILY_EVERY)) {
    try {
      result.daily = { saved: await save(await fetchDaily()) };
    } catch (e) {
      result.daily = { saved: 0, error: e instanceof Error ? e.message : "Could not reach MetalCharts" };
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

type BoardRow = Row & { fetched_at: string; prev_price: number | null };
/** A daily quote older than this is not "today's price" any more, so the monthly figure is shown instead. */
const DAILY_FRESH_DAYS = 6;

function daysBetween(a: string, b: string) {
  return Math.round((new Date(`${b}T00:00:00Z`).getTime() - new Date(`${a}T00:00:00Z`).getTime()) / 86_400_000);
}

function toQuote(r: BoardRow): Quote | null {
  const item = commodityByKey.get(r.commodity);
  if (!item) return null;
  const price = Number(r.price);
  const changePct = r.source === "daily" && r.change_pct != null ? Number(r.change_pct) : pctChange(price, r.prev_price == null ? null : Number(r.prev_price));
  return { key: item.key, name: item.name, code: item.code, source: r.source, price, unit: item.unit, period: r.period, changePct };
}

export type LocalPrice = {
  mineralId: string;
  name: string;
  buy: number | null;
  buyChangePct: number | null;
  sell: number | null;
  sellChangePct: number | null;
  /** Date of the newest entry, or null when no price has been set. */
  updated: string | null;
};

export type PriceBoard =
  | { ready: false }
  | {
      ready: true;
      /** The headline price of each mineral: today's quote when there is a fresh one, otherwise the latest monthly average. */
      quotes: Quote[];
      /** The latest monthly average of each mineral, for the line under a daily quote. */
      monthly: Record<string, Quote>;
      local: LocalPrice[];
      usdRate: number | null;
      lastFetched: string | null;
      /** True when a source has not been read for long enough that a refresh is due. */
      due: boolean;
    };

async function loadLocal(db: SupabaseClient): Promise<LocalPrice[]> {
  const [minerals, prices] = await Promise.all([
    db.from("minerals").select("id, name").eq("is_active", true).eq("is_waste", false).order("name"),
    db.from("mineral_prices").select("mineral_id, side, price_per_tonne, effective_from, created_at").not("price_per_tonne", "is", null).order("effective_from", { ascending: false }).order("created_at", { ascending: false }).limit(1000),
  ]);
  if (minerals.error || prices.error) return [];
  return (minerals.data ?? []).map((m) => {
    const mine = (prices.data ?? []).filter((p) => p.mineral_id === m.id);
    const side = (s: "buy" | "sell") => {
      const [now, before] = mine.filter((p) => p.side === s);
      const price = now ? Number(now.price_per_tonne) : null;
      return { price, change: price != null && before ? pctChange(price, Number(before.price_per_tonne)) : null };
    };
    const buy = side("buy");
    const sell = side("sell");
    return {
      mineralId: m.id as string,
      name: m.name as string,
      buy: buy.price,
      buyChangePct: buy.change,
      sell: sell.price,
      sellChangePct: sell.change,
      updated: (mine[0]?.effective_from as string | undefined) ?? null,
    };
  });
}

/** Everything the Prices page and the scrolling strip need. `ready: false` means the database update has not been run. */
export async function loadPriceBoard(db: SupabaseClient): Promise<PriceBoard> {
  const [board, settings, local] = await Promise.all([
    db.from("market_price_board").select("commodity, source, period, price, currency, unit, change_pct, fetched_at, prev_price"),
    db.from("settings").select("usd_ngn_rate").eq("id", true).maybeSingle(),
    loadLocal(db),
  ]);
  if (board.error || settings.error) return { ready: false };

  const rows = (board.data ?? []) as BoardRow[];
  const today = todayISO();
  const quotes: Quote[] = [];
  const monthly: Record<string, Quote> = {};
  for (const item of commodities) {
    const imf = rows.find((r) => r.commodity === item.key && r.source === "imf");
    const daily = rows.find((r) => r.commodity === item.key && r.source === "daily");
    const imfQuote = imf ? toQuote(imf) : null;
    if (imfQuote) monthly[item.key] = imfQuote;
    const fresh = daily && daysBetween(daily.period, today) <= DAILY_FRESH_DAYS ? toQuote(daily) : null;
    const head = fresh ?? imfQuote;
    if (head) quotes.push(head);
  }

  const fetchedAt = (source: PriceSource) => Math.max(0, ...rows.filter((r) => r.source === source).map((r) => new Date(r.fetched_at).getTime()));
  const newest = Math.max(fetchedAt("imf"), fetchedAt("daily"));
  const due = Date.now() - fetchedAt("imf") > IMF_EVERY || (dailyConfigured() && Date.now() - fetchedAt("daily") > DAILY_EVERY);

  const rate = settings.data?.usd_ngn_rate;
  return { ready: true, quotes, monthly, local, usdRate: rate == null ? null : Number(rate), lastFetched: newest ? new Date(newest).toISOString() : null, due };
}

export type HistoryPoint = { period: string; price: number };

/** Monthly averages for the trend charts, oldest first, by mineral. */
export async function loadHistory(db: SupabaseClient): Promise<Record<string, HistoryPoint[]>> {
  const { data, error } = await db.from("market_prices").select("commodity, period, price").eq("source", "imf").gte("period", `${monthsAgo(36)}-01`).order("period").limit(1000);
  const out: Record<string, HistoryPoint[]> = {};
  if (error) return out;
  for (const r of data ?? []) (out[r.commodity as string] ??= []).push({ period: r.period as string, price: Number(r.price) });
  return out;
}

/** The scrolling strip: world prices first, then the shed's own buying prices. Never throws: an empty list hides the strip. */
export async function loadTicker(db: SupabaseClient): Promise<TickerItem[]> {
  try {
    const board = await loadPriceBoard(db);
    if (!board.ready) return [];
    const world: TickerItem[] = board.quotes.map((q) => ({
      id: q.key,
      label: q.name,
      price: `${formatUsd(q.price)}${unitShort(q.unit)}`,
      changePct: q.changePct,
      note: q.source === "imf" ? periodLabel(q.period, "imf", true) : "today",
    }));
    const local: TickerItem[] = board.local
      .filter((l) => l.buy != null || l.sell != null)
      .map((l) => ({
        id: `local-${l.mineralId}`,
        label: l.name,
        price: `${formatNairaWhole((l.buy ?? l.sell)!)}/t`,
        changePct: l.buy != null ? l.buyChangePct : l.sellChangePct,
        note: l.buy != null ? "we buy" : "we sell",
      }));
    const year = USGS.years[USGS.years.length - 1];
    const reference: TickerItem[] = referencePrices
      .filter((r) => r.world)
      .map((r) => {
        const v = r.world!.values;
        return { id: `ref-${r.key}`, label: r.name, price: `${formatUsd(v[v.length - 1])}${r.world!.unitShort}`, changePct: pctChange(v[v.length - 1], v[v.length - 2]), note: `${year} avg` };
      });
    return [...world, ...reference, ...local];
  } catch {
    return [];
  }
}
