import type { InvestmentSummary, PayoutFrequency, RatePeriod } from "@/lib/types";

export type ScheduleLine = { period_start: string; period_end: string; due_date: string; amount_due: number };

const day = 86_400_000;
const parse = (iso: string) => new Date(`${iso}T00:00:00Z`);
const fmt = (d: Date) => d.toISOString().slice(0, 10);
const daysBetween = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / day);

function addMonths(d: Date, n: number) {
  const out = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
  // 31 Jan + 1 month = 28 Feb, not 3 Mar.
  const last = new Date(Date.UTC(out.getUTCFullYear(), out.getUTCMonth() + 1, 0)).getUTCDate();
  out.setUTCDate(Math.min(d.getUTCDate(), last));
  return out;
}

/** "2026-12-16" plus 6 months = "2027-06-16". */
export function addMonthsISO(iso: string, months: number) {
  return fmt(addMonths(parse(iso), months));
}

export function daysBetweenISO(a: string, b: string) {
  return daysBetween(parse(a), parse(b));
}

/**
 * A plan at a yearly rate for a number of months: the yearly rate is split by the months,
 * so 40% a year for 6 months is 20%. Withholding tax comes off the interest.
 */
export function planReturn(input: { amount: number; ratePa: number; months: number; whtPct: number }) {
  const termPct = (input.ratePa * input.months) / 12;
  const interest = Math.round(((input.amount * termPct) / 100) * 100) / 100;
  const wht = Math.round(((interest * input.whtPct) / 100) * 100) / 100;
  return { termPct, monthlyPct: input.ratePa / 12, interest, wht, net: Math.round((interest - wht) * 100) / 100, total: Math.round((input.amount + interest - wht) * 100) / 100 };
}

/** Whole months between two dates, plus the leftover days as a share of 30. */
function monthsBetween(a: Date, b: Date) {
  let months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
  if (addMonths(a, months) > b) months--;
  return months + daysBetween(addMonths(a, months), b) / 30;
}

/**
 * The payout dates and amounts for a fixed-rate investment.
 * A full week at a weekly rate, or a full month at a monthly rate, pays exactly the rate.
 * Part periods are paid by the day. Profit-share investments have no schedule: their
 * payouts are entered when the profit is known.
 */
export function buildSchedule(input: {
  amount: number;
  start: string;
  end: string;
  ratePct: number;
  ratePeriod: RatePeriod;
  frequency: PayoutFrequency;
}): ScheduleLine[] {
  const start = parse(input.start);
  const end = parse(input.end);
  if (!(end > start) || !(input.amount > 0)) return [];
  const totalDays = daysBetween(start, end);

  const units = (a: Date, b: Date) => {
    switch (input.ratePeriod) {
      case "per_week":
        return daysBetween(a, b) / 7;
      case "per_month":
        return monthsBetween(a, b);
      case "per_annum":
        return daysBetween(a, b) / 365;
      case "whole_term":
        return daysBetween(a, b) / totalDays;
    }
  };

  const lines: ScheduleLine[] = [];
  let from = start;
  for (let n = 1; from < end && lines.length < 520; n++) {
    let to = input.frequency === "weekly" ? new Date(start.getTime() + n * 7 * day) : input.frequency === "monthly" ? addMonths(start, n) : end;
    if (to > end) to = end;
    const amount = Math.round(((input.amount * input.ratePct) / 100) * units(from, to) * 100) / 100;
    if (amount > 0) lines.push({ period_start: fmt(from), period_end: fmt(to), due_date: fmt(to), amount_due: amount });
    from = to;
  }
  return lines;
}

/** Where an investment stands, in plain words. */
export function investmentState(i: InvestmentSummary, today: string): { tone: "ok" | "warn" | "danger" | "neutral" | "info" | "brand"; label: string } {
  if (i.voided_at) return { tone: "neutral", label: "Void" };
  if (i.status === "closed") return { tone: "neutral", label: "Closed, money handed back" };
  if (Number(i.paid_in) <= 0.004) return { tone: "warn", label: "Waiting for the money" };
  if (Number(i.due_now) > 0.004) return { tone: "danger", label: "Payout due" };
  if (i.end_date && i.end_date <= today) return { tone: "warn", label: "Ended, principal to hand back" };
  return { tone: "ok", label: "Active" };
}

