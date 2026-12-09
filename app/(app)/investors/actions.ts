"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { requireFeature } from "@/lib/access";
import { sendAlert } from "@/lib/email";
import { buildSchedule } from "@/lib/investments";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/types";
import { formatMoney, todayISO } from "@/lib/utils";
import { nameRule, optionalText } from "@/lib/validation";

const method = z.enum(["transfer", "cash", "pos", "cheque", "other"], "Choose how it was paid");
const fail = (error: z.ZodError): FormState => ({ error: "Check the highlighted fields.", fieldErrors: z.flattenError(error).fieldErrors });
const text = (formData: FormData, key: string) => String(formData.get(key) ?? "");

function refresh(id?: string) {
  revalidatePath("/investors", "layout");
  if (id) revalidatePath(`/investors/${id}`);
  revalidatePath("/invoices");
  revalidatePath("/payments");
  revalidatePath("/dashboard");
}

const investmentSchema = z
  .object({
    investor_id: z.string(),
    investor_name: z.string().trim().max(160, "Too long"),
    amount: z.coerce.number("Enter the amount invested").positive("Must be more than 0").max(1e11, "Too large"),
    start_date: z.iso.date("Enter the start date"),
    end_date: z
      .string()
      .trim()
      .transform((v) => (v === "" ? null : v))
      .refine((v) => v === null || z.iso.date().safeParse(v).success, "Enter a valid end date"),
    purpose: optionalText(300),
    return_type: z.enum(["fixed_rate", "profit_share", "flexible"], "Choose how the investor is paid"),
    estimated_profit: z
      .string()
      .trim()
      .transform((v) => (v === "" ? null : Number(v)))
      .refine((v) => v === null || (Number.isFinite(v) && v >= 0 && v <= 1e11), "Enter a valid amount"),
    rate_pct: z.coerce.number().min(0, "Cannot be negative").max(1000, "Too high"),
    rate_period: z.enum(["per_week", "per_month", "per_annum", "whole_term"]),
    profit_share_pct: z.coerce.number().min(0, "Cannot be negative").max(100, "Cannot be more than 100"),
    payout_frequency: z.enum(["weekly", "monthly", "at_maturity"], "Choose how often they are paid"),
    notes: optionalText(500),
    lots: z.array(z.uuid()),
  })
  .superRefine((v, ctx) => {
    if (v.end_date && v.end_date <= v.start_date) ctx.addIssue({ code: "custom", path: ["end_date"], message: "The end date must be after the start date" });
    if (v.return_type === "fixed_rate") {
      if (!(v.rate_pct > 0)) ctx.addIssue({ code: "custom", path: ["rate_pct"], message: "Enter the rate" });
      if (!v.end_date) ctx.addIssue({ code: "custom", path: ["end_date"], message: "A fixed-rate investment needs an end date, so the payout dates can be worked out" });
    } else if (v.return_type === "profit_share" && !(v.profit_share_pct > 0)) {
      ctx.addIssue({ code: "custom", path: ["profit_share_pct"], message: "Enter the share of profit" });
    }
  });

export async function saveInvestment(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireFeature("investors");
  const parsed = investmentSchema.safeParse({
    investor_id: text(formData, "investor_id"),
    investor_name: text(formData, "investor_name"),
    amount: text(formData, "amount"),
    start_date: text(formData, "start_date"),
    end_date: text(formData, "end_date"),
    purpose: text(formData, "purpose"),
    return_type: text(formData, "return_type"),
    estimated_profit: text(formData, "estimated_profit"),
    rate_pct: text(formData, "rate_pct") || "0",
    rate_period: text(formData, "rate_period") || "per_month",
    profit_share_pct: text(formData, "profit_share_pct") || "0",
    payout_frequency: text(formData, "payout_frequency"),
    notes: text(formData, "notes"),
    lots: formData.getAll("lots").map(String),
  });
  if (!parsed.success) return fail(parsed.error);
  const v = parsed.data;
  const supabase = await createClient();

  // The investor: an existing contact, or a new name that is saved as an Investor contact.
  let investorId = v.investor_id;
  if (investorId === "new") {
    const named = nameRule("Name").safeParse(v.investor_name);
    if (!named.success) return { error: "Check the highlighted fields.", fieldErrors: { investor_name: [named.error.issues[0]?.message ?? "Enter the name"] } };
    const created = await supabase.from("parties").insert({ name: named.data, roles: ["investor"] }).select("id").single();
    if (created.error) return { error: created.error.message };
    investorId = created.data.id;
  } else if (!z.uuid().safeParse(investorId).success) {
    return { error: "Check the highlighted fields.", fieldErrors: { investor_id: ["Choose the investor"] } };
  } else {
    const { data: party } = await supabase.from("parties").select("roles").eq("id", investorId).maybeSingle();
    const roles = (party?.roles ?? []) as string[];
    if (party && !roles.includes("investor")) await supabase.from("parties").update({ roles: [...roles, "investor"] }).eq("id", investorId);
  }

  const fixed = v.return_type === "fixed_rate";
  const schedule = fixed && v.end_date ? buildSchedule({ amount: v.amount, start: v.start_date, end: v.end_date, ratePct: v.rate_pct, ratePeriod: v.rate_period, frequency: v.payout_frequency }) : [];

  const flexible = v.return_type === "flexible";
  const args = {
    p_investor: investorId,
    p_amount: v.amount,
    p_start: v.start_date,
    p_end: v.end_date,
    p_purpose: v.purpose,
    // A flexible agreement is stored as a profit share with no percentage fixed.
    p_return_type: fixed ? "fixed_rate" : "profit_share",
    p_rate_pct: fixed ? v.rate_pct : null,
    p_rate_period: fixed ? v.rate_period : null,
    p_profit_share_pct: fixed || flexible ? null : v.profit_share_pct,
    p_payout_frequency: flexible ? "at_maturity" : v.payout_frequency,
    p_notes: v.notes,
    p_lots: v.lots,
    p_schedule: schedule,
  };
  const { data, error } = await supabase.rpc("create_investment", flexible ? { ...args, p_estimated_profit: v.estimated_profit } : args);
  if (error) {
    return { error: flexible && /investments_share|create_investment|schema cache/.test(error.message) ? "The database update for flexible investments has not been run yet." : error.message };
  }

  after(() =>
    sendAlert(supabase, {
      subject: `New investment of ${formatMoney(v.amount)} recorded`,
      heading: "New investment recorded",
      facts: [
        ["Amount", formatMoney(v.amount)],
        ["Starts", v.start_date],
      ],
      path: `/investors/${data}`,
      linkLabel: "Open the investment",
    }),
  );

  refresh();
  redirect(`/investors/${data}`);
}

const paySchema = z.object({
  amount: z.coerce.number("Enter the amount").positive("Must be more than 0"),
  payment_date: z.iso.date("Enter the date").refine((d) => d <= todayISO(), "The date cannot be in the future"),
  method,
  reference: optionalText(80),
  notes: optionalText(300),
});

/** Money out to the investor: against one payout, or (no payout) principal handed back. */
export async function payInvestor(investmentId: string, dividendId: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireFeature("investors");
  const parsed = paySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.from("payments").insert({ ...parsed.data, direction: "out", investment_id: investmentId, dividend_id: dividendId });
  if (error) return { error: error.message };
  refresh(investmentId);
  return { ok: true };
}

const payoutSchema = z
  .object({
    period_start: z.iso.date("Enter the first day covered"),
    period_end: z.iso.date("Enter the last day covered"),
    due_date: z.iso.date("Enter the date it is due"),
    amount_due: z.coerce.number("Enter the amount").positive("Must be more than 0").max(1e11, "Too large"),
    notes: optionalText(300),
  })
  .refine((v) => v.period_end >= v.period_start, { path: ["period_end"], message: "Must not be before the first day" });

/** A payout entered by hand: the profit share once it is known, or an extra payment. */
export async function addPayout(investmentId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireFeature("investors");
  const parsed = payoutSchema.safeParse({
    period_start: text(formData, "period_start"),
    period_end: text(formData, "period_end"),
    due_date: text(formData, "due_date"),
    amount_due: text(formData, "amount_due"),
    notes: text(formData, "notes"),
  });
  if (!parsed.success) return fail(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.from("dividends").insert({ ...parsed.data, investment_id: investmentId });
  if (error) return { error: error.message };
  refresh(investmentId);
  return { ok: true };
}

/** Cancels a payout that has had nothing paid on it. */
export async function voidPayout(investmentId: string, dividendId: string) {
  await requireFeature("investors");
  const supabase = await createClient();
  const { count } = await supabase.from("payments").select("id", { count: "exact", head: true }).eq("dividend_id", dividendId).is("voided_at", null);
  if (!count) await supabase.from("dividends").update({ status: "void" }).eq("id", dividendId).eq("status", "due");
  refresh(investmentId);
}

/** Removes a payment to the investor (kept in the audit log). */
export async function voidInvestorPayment(investmentId: string, paymentId: string) {
  await requireFeature("investors");
  const supabase = await createClient();
  await supabase.from("payments").update({ voided_at: new Date().toISOString(), void_reason: "Entered in error" }).eq("id", paymentId).eq("investment_id", investmentId).is("voided_at", null);
  refresh(investmentId);
}

/** Voids an investment that has had no money paid in or out, together with its invoice and payouts. */
export async function voidInvestment(investmentId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireFeature("investors");
  const reason = text(formData, "reason").trim();
  if (reason.length < 3) return { error: "Give a reason for voiding this investment." };

  const supabase = await createClient();
  const { count } = await supabase.from("payments").select("id", { count: "exact", head: true }).eq("investment_id", investmentId).is("voided_at", null);
  if (count) return { error: "Money has been recorded on this investment. Remove the payments first." };

  const now = new Date().toISOString();
  const { error } = await supabase.from("investments").update({ voided_at: now, void_reason: reason, status: "void" }).eq("id", investmentId);
  if (error) return { error: error.message };
  await supabase.from("dividends").update({ status: "void" }).eq("investment_id", investmentId);
  await supabase.from("invoices").update({ voided_at: now, void_reason: reason, status: "void" }).eq("investment_id", investmentId);
  refresh(investmentId);
  redirect("/investors");
}

/** Money the investor brings in, recorded against the investment's invoice. It gets a receipt to sign. */
export async function receiveInvestment(investmentId: string, invoiceId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireFeature("investors");
  const parsed = paySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.from("payments").insert({ ...parsed.data, direction: "in", invoice_id: invoiceId, investment_id: investmentId });
  if (error) return { error: error.message };
  refresh(investmentId);
  return { ok: true };
}
