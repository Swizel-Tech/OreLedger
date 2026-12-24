/**
 * Yearly reference prices for the minerals no exchange quotes: tantalite,
 * columbite (niobium), zircon, ilmenite and monazite. Nobody publishes a free
 * daily feed for these, so the page shows the two official figures there are:
 *
 *  - World: the yearly averages the U.S. Geological Survey prints in its
 *    Mineral Commodity Summaries (February each year; the last year is its estimate).
 *  - Nigeria: the "market value" the Ministry of Solid Minerals Development
 *    set for working out royalty, effective 4 July 2024.
 *
 * Both are slow-moving reference figures, not today's market. To bring them up
 * to date, change the numbers here when a new edition comes out.
 * Safe to import from server and browser code.
 */

export const USGS = {
  name: "U.S. Geological Survey",
  edition: "Mineral Commodity Summaries 2026",
  link: "https://www.usgs.gov/centers/national-minerals-information-center/mineral-commodity-summaries",
  years: [2021, 2022, 2023, 2024, 2025],
} as const;

export const NIGERIA = {
  name: "Ministry of Solid Minerals Development",
  edition: "Royalty rates, effective 4 July 2024",
  link: "https://msmd.gov.ng/wp-content/uploads/2024/07/NEW-ROYALTY-RATES-4TH-JULY-2024-MSMD.pdf",
} as const;

export type ReferencePrice = {
  key: string;
  name: string;
  /** What the mineral is for, for people who know the metal's name but not the ore's (or the other way round). */
  also: string;
  /** The world figure. null = the USGS prints no price for it. */
  world: {
    /** Exactly what is priced, in plain words. */
    basis: string;
    /** "per tonne", "per kilogram of Ta₂O₅ contained"… */
    unit: string;
    unitShort: string;
    /** One value a year, matching USGS.years. US dollars. */
    values: number[];
  } | null;
  /** Nigeria's official values, in naira per tonne. */
  nigeria: { label: string; perTonne: number }[];
};

export const referencePrices: ReferencePrice[] = [
  {
    key: "tantalite",
    name: "Tantalite",
    also: "Tantalum ore",
    world: { basis: "Tantalite ore", unit: "per kilogram of Ta₂O₅ contained", unitShort: "/kg Ta₂O₅", values: [158, 196, 170, 167, 180] },
    nigeria: [
      { label: "Crude, under 30% Ta₂O₅", perTonne: 12_000_000 },
      { label: "Concentrate, over 30% Ta₂O₅", perTonne: 60_000_000 },
    ],
  },
  {
    key: "columbite",
    name: "Columbite",
    also: "Niobium ore",
    world: { basis: "Ferroniobium, the form most niobium is sold in", unit: "per kilogram", unitShort: "/kg", values: [21, 25, 25, 26, 26] },
    nigeria: [
      { label: "Ore, under 30% Nb₂O₅", perTonne: 6_000_000 },
      { label: "Concentrate, over 30% Nb₂O₅", perTonne: 10_000_000 },
    ],
  },
  {
    key: "zircon",
    name: "Zircon",
    also: "Zirconium sand",
    world: { basis: "Premium grade, delivered to China", unit: "per tonne", unitShort: "/t", values: [1530, 2300, 2160, 2000, 1800] },
    nigeria: [{ label: "Zircon sand", perTonne: 20_000 }],
  },
  {
    key: "ilmenite",
    name: "Ilmenite",
    also: "Titanium ore",
    world: { basis: "Ilmenite and leucoxene, bulk, loaded in Australia", unit: "per tonne", unitShort: "/t", values: [595, 530, 389, 497, 400] },
    nigeria: [{ label: "Ilmenite", perTonne: 33_333 }],
  },
  {
    key: "monazite",
    name: "Monazite",
    also: "Rare earth ore",
    world: null,
    nigeria: [{ label: "Monazite", perTonne: 20_000 }],
  },
];
