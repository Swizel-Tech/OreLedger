import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { appConfig } from "@/config/app";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const naira = new Intl.NumberFormat(appConfig.locale, {
  style: "currency",
  currency: appConfig.currency,
  minimumFractionDigits: 2,
});

const kg = new Intl.NumberFormat(appConfig.locale, { maximumFractionDigits: 3 });

export function formatMoney(value: number | null | undefined) {
  return value == null ? "—" : naira.format(value);
}

export function formatKg(value: number | null | undefined) {
  return value == null ? "—" : `${kg.format(value)} kg`;
}

export function formatDate(value: string | Date | null | undefined) {
  if (!value) return "—";
  return new Intl.DateTimeFormat(appConfig.locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: appConfig.timeZone,
  }).format(typeof value === "string" ? new Date(value) : value);
}

/** Today's date (YYYY-MM-DD) in the business time zone. */
export function todayISO() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: appConfig.timeZone }).format(new Date());
}

const pct = new Intl.NumberFormat(appConfig.locale, { maximumFractionDigits: 2 });

export function formatPct(value: number | null | undefined) {
  return value == null ? "—" : `${pct.format(value)}%`;
}
