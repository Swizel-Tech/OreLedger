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

const tonnes = new Intl.NumberFormat(appConfig.locale, { minimumFractionDigits: 2, maximumFractionDigits: 3 });

/** Kilograms shown as tonnes, e.g. 2000 -> "2.00". */
export function tonnesNumber(kgValue: number | null | undefined) {
  return kgValue == null ? "—" : tonnes.format(kgValue / 1000);
}

export function formatTonnes(kgValue: number | null | undefined) {
  return kgValue == null ? "—" : `${tonnes.format(kgValue / 1000)} t`;
}

/** "14:05:00" -> "2:05 pm" */
export function formatTime(value: string | null | undefined) {
  if (!value) return null;
  const [h, m] = value.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) return "—";
  return new Intl.DateTimeFormat(appConfig.locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: appConfig.timeZone,
  }).format(new Date(value));
}

/** Current time (HH:MM, 24-hour) in the business time zone. */
export function nowTime() {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: appConfig.timeZone,
  }).format(new Date());
}
