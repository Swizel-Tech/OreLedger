/**
 * The minerals shown on the Prices page and where each world price comes from.
 * Safe to import from both server and browser code.
 *
 * Two sources:
 *  - "imf": the IMF Primary Commodity Price System. Official, free, monthly averages.
 *  - "daily": MetalCharts, a free daily quote service. Indicative, and only for some metals.
 */

export type PriceUnit = "t" | "toz" | "lb";

export type Commodity = {
  key: string;
  name: string;
  /** Short code for the scrolling strip. */
  code: string;
  /** IMF indicator code. */
  imf: string;
  /** MetalCharts symbol, where it quotes this metal. */
  daily?: string;
  /** What one unit of the price buys. null = the IMF does not state it for this series. */
  unit: PriceUnit | null;
  /** What the IMF series actually tracks, in plain words. */
  basis: string;
  group: "Shed minerals" | "Base metals" | "Battery and alloy metals" | "Precious metals";
};

export const commodities: Commodity[] = [
  { key: "tin", name: "Tin", code: "TIN", imf: "PTIN", daily: "SN", unit: "t", basis: "Refined tin metal", group: "Shed minerals" },
  { key: "iron_ore", name: "Iron ore", code: "IRON", imf: "PIORECR", unit: "t", basis: "Iron ore fines", group: "Shed minerals" },
  { key: "copper", name: "Copper", code: "COPPER", imf: "PCOPP", daily: "HG", unit: "t", basis: "Refined copper", group: "Base metals" },
  { key: "aluminium", name: "Aluminium", code: "ALU", imf: "PALUM", daily: "ALI", unit: "t", basis: "Primary aluminium", group: "Base metals" },
  { key: "zinc", name: "Zinc", code: "ZINC", imf: "PZINC", daily: "ZN", unit: "t", basis: "Refined zinc", group: "Base metals" },
  { key: "lead", name: "Lead", code: "LEAD", imf: "PLEAD", daily: "PB", unit: "t", basis: "Refined lead", group: "Base metals" },
  { key: "nickel", name: "Nickel", code: "NICKEL", imf: "PNICK", daily: "NI", unit: "t", basis: "Refined nickel", group: "Base metals" },
  { key: "cobalt", name: "Cobalt", code: "COBALT", imf: "PCOBA", daily: "CO", unit: "t", basis: "Cobalt metal", group: "Battery and alloy metals" },
  { key: "lithium", name: "Lithium", code: "LITHIUM", imf: "PLITH", unit: null, basis: "Battery grade, 99%", group: "Battery and alloy metals" },
  { key: "manganese", name: "Manganese", code: "MANG", imf: "PMANGELE", unit: "t", basis: "Manganese metal", group: "Battery and alloy metals" },
  { key: "chromium", name: "Chromium", code: "CHROME", imf: "PCHROM", unit: null, basis: "99.2%, coarse particle", group: "Battery and alloy metals" },
  { key: "molybdenum", name: "Molybdenum", code: "MOLY", imf: "PLMMODY", unit: "t", basis: "Molybdenum", group: "Battery and alloy metals" },
  { key: "vanadium", name: "Vanadium", code: "VANAD", imf: "PVANPENT", unit: null, basis: "Vanadium pentoxide, delivered NW Europe", group: "Battery and alloy metals" },
  { key: "silicon", name: "Silicon", code: "SILICON", imf: "PSILLUMP", unit: "t", basis: "Silicon metal", group: "Battery and alloy metals" },
  { key: "rare_earths", name: "Rare earths", code: "REE", imf: "PREODOM", unit: null, basis: "Rare earth carbonate, 42-45% oxide", group: "Battery and alloy metals" },
  { key: "uranium", name: "Uranium", code: "URANIUM", imf: "PURAN", daily: "UXA", unit: "lb", basis: "Uranium oxide", group: "Battery and alloy metals" },
  { key: "gold", name: "Gold", code: "GOLD", imf: "PGOLD", daily: "XAU", unit: "toz", basis: "Gold bullion", group: "Precious metals" },
  { key: "silver", name: "Silver", code: "SILVER", imf: "PSILVER", daily: "XAG", unit: "toz", basis: "Silver bullion", group: "Precious metals" },
  { key: "platinum", name: "Platinum", code: "PLAT", imf: "PPLAT", daily: "XPT", unit: "toz", basis: "Platinum", group: "Precious metals" },
  { key: "palladium", name: "Palladium", code: "PALL", imf: "PPALLA", daily: "XPD", unit: "toz", basis: "Palladium", group: "Precious metals" },
];

export const commodityByKey = new Map(commodities.map((c) => [c.key, c]));
export const groupOrder: Commodity["group"][] = ["Shed minerals", "Base metals", "Battery and alloy metals", "Precious metals"];

export const sourceNames = { imf: "IMF", daily: "MetalCharts" } as const;
export const sourceLinks = {
  imf: "https://www.imf.org/en/Research/commodity-prices",
  daily: "https://metalcharts.org",
} as const;

export type PriceSource = keyof typeof sourceNames;

/** One mineral's current world price, ready to show. */
export type Quote = {
  key: string;
  name: string;
  code: string;
  source: PriceSource;
  price: number;
  unit: PriceUnit | null;
  /** YYYY-MM-DD: first of the month for the IMF, the day for daily quotes. */
  period: string;
  /** Percent change against the period before; null when there is nothing to compare with. */
  changePct: number | null;
};

/** One line of the scrolling strip. */
export type TickerItem = {
  id: string;
  label: string;
  price: string;
  changePct: number | null;
  /** Shown small after the price, e.g. "Nov" or "local". */
  note: string;
};

export function unitLabel(unit: PriceUnit | null) {
  if (unit === "t") return "per tonne";
  if (unit === "toz") return "per troy ounce";
  if (unit === "lb") return "per pound";
  return "unit not stated";
}
/** "in US dollars per tonne", for a sentence. */
export function unitPhrase(unit: PriceUnit | null) {
  return unit ? `in US dollars ${unitLabel(unit)}` : "in US dollars (the IMF does not state the unit)";
}
export function unitShort(unit: PriceUnit | null) {
  return unit === "t" ? "/t" : unit === "toz" ? "/oz" : unit === "lb" ? "/lb" : "";
}

/** $44,151 or $93.42: cents only where they matter. */
export function formatUsd(value: number) {
  const digits = Math.abs(value) >= 1000 ? 0 : 2;
  return `$${value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

/** ₦68,434,000: whole naira, since the rate itself is approximate. */
export function formatNairaWhole(value: number) {
  return `₦${Math.round(value).toLocaleString("en-NG")}`;
}

/** ₦68.43m, ₦1.2bn, ₦144.8k: naira short enough to sit beside the dollar price on a small card. */
export function formatNairaShort(value: number) {
  const a = Math.abs(value);
  const trim = (v: number, d: number) => v.toLocaleString("en-NG", { minimumFractionDigits: 0, maximumFractionDigits: d });
  if (a >= 1e9) return `₦${trim(value / 1e9, 2)}bn`;
  if (a >= 1e6) return `₦${trim(value / 1e6, 2)}m`;
  if (a >= 1e5) return `₦${trim(value / 1e3, 0)}k`;
  if (a >= 1e3) return `₦${trim(value / 1e3, 1)}k`;
  return `₦${trim(value, 0)}`;
}

/** "+2.4%" / "−14.6%" / "0.0%" */
export function formatChange(pct: number) {
  const rounded = Math.round(pct * 10) / 10;
  const sign = rounded > 0 ? "+" : rounded < 0 ? "−" : "";
  return `${sign}${Math.abs(rounded).toFixed(1)}%`;
}

/** "2026-11-01" -> "Nov 2026" (monthly) or "24 Dec" (daily). */
export function periodLabel(period: string, source: PriceSource, short = false) {
  const d = new Date(`${period}T00:00:00Z`);
  if (source === "imf") {
    return d.toLocaleDateString("en-GB", short ? { month: "short", timeZone: "UTC" } : { month: "short", year: "numeric", timeZone: "UTC" });
  }
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

export function pctChange(now: number, before: number | null | undefined) {
  if (before == null || !(before > 0)) return null;
  return ((now - before) / before) * 100;
}
