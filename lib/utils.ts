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
