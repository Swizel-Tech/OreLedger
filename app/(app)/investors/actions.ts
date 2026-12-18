"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { requireFeature } from "@/lib/access";
import { resolveContact } from "@/lib/contacts";
import { sendAlert } from "@/lib/email";
import { addMonthsISO, planReturn } from "@/lib/investments";
import { loadPlanRates } from "@/lib/plan-rates";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/types";
import { formatMoney, todayISO } from "@/lib/utils";
import { optionalText } from "@/lib/validation";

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

const investmentSchema = z.object({
  plan: z.enum(["fixed", "profit_share", "flexible"], "Choose a plan"),
  term_months: z.coerce.number("Choose how long").int().min(1, "Choose how long").max(12, "12 months at most"),
  amount: z.coerce.number("Enter the amount invested").positive("Must be more than 0").max(1e11, "Too large"),
  start_date: z.iso.date("Enter the start date"),
  purpose: optionalText(300),
  notes: optionalText(500),
  lots: z.array(z.uuid()),
  rate_pa: z.coerce.number().min(0).max(1000).optional(),
  agree: z.literal("on", "Tick the box to confirm the terms"),
});

export async function saveInvestment(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireFeature("investors");
  const parsed = investmentSchema.safeParse({
    plan: text(formData, "plan"),
    term_months: text(formData, "term_months"),
    amount: text(formData, "amount"),
    start_date: text(formData, "start_date"),
    purpose: text(formData, "purpose"),
    notes: text(formData, "notes"),
    lots: formData.getAll("lots").map(String),
    rate_pa: text(formData, "rate_pa") || undefined,
    agree: text(formData, "agree"),
  });
  if (!parsed.success) return fail(parsed.error);
  const v = parsed.data;
  const supabase = await createClient();

  // The investor: picked from contacts, or typed in and added to them now.
  const investor = await resolveContact(supabase, formData, "investor_id", "investor", { required: true, missing: "Pick the investor or type their name" });
  if ("error" in investor) return { error: "Check the highlighted fields.", fieldErrors: { [investor.field]: [investor.error] } };

  // Rates always come from Settings, never from the form.
  const rates = await loadPlanRates(supabase);
  const end = addMonthsISO(v.start_date, v.term_months);
  const months = `${v.term_months} ${v.term_months === 1 ? "month" : "months"}`;
  const fixed = v.plan === "fixed";
  // The fixed plan's rate is agreed per investor, inside the range set in Settings.
  const fixedRate = Math.round((v.rate_pa ?? rates.fixed) * 1000) / 1000;
  if (fixed && (fixedRate < rates.fixedMin - 1e-9 || fixedRate > rates.fixed + 1e-9)) {
    return { error: `The fixed plan rate must be between ${rates.fixedMin}% and ${rates.fixed}% a year.` };
  }
  const fixedReturn = planReturn({ amount: v.amount, ratePa: fixedRate, months: v.term_months, whtPct: rates.wht });
  const flexReturn = rates.flexible ? planReturn({ amount: v.amount, ratePa: rates.flexible, months: v.term_months, whtPct: rates.wht }) : null;

  const terms = fixed
    ? `Fixed plan: ${fixedRate}% a year for ${months} = ${Number(fixedReturn.termPct.toFixed(2))}%. Interest ${formatMoney(fixedReturn.interest)}${rates.wht > 0 ? `, less ${rates.wht}% withholding tax ${formatMoney(fixedReturn.wht)}` : ""}. Paid at maturity with the principal.`
    : v.plan === "profit_share"
      ? `Profit sharing plan for ${months}. The share is announced when profit is declared.`
      : `Flexible plan for ${months}. Rate set by market forces and can change${rates.flexible ? ` (${rates.flexible}% a year on the day it started)` : ""}.`;

  const args = {
    p_investor: investor.id,
    p_amount: v.amount,
    p_start: v.start_date,
    p_end: end,
    p_purpose: v.purpose,
    // Profit sharing and flexible are both stored as a profit share with no percentage fixed.
    p_return_type: fixed ? "fixed_rate" : "profit_share",
    p_rate_pct: fixed ? fixedRate : null,
    p_rate_period: fixed ? "per_annum" : null,
    p_profit_share_pct: null,
    p_payout_frequency: "at_maturity",
    p_notes: v.notes ? `${terms} ${v.notes}` : terms,
    p_lots: v.lots,
    // One payout at maturity: the interest after withholding tax.
    p_schedule: fixed && fixedReturn.net > 0 ? [{ period_start: v.start_date, period_end: end, due_date: end, amount_due: fixedReturn.net }] : [],
  };
  const { data, error } = await supabase.rpc("create_investment", v.plan === "flexible" && flexReturn ? { ...args, p_estimated_profit: flexReturn.net } : args);
  if (error) {
    return { error: /investments_share|create_investment|schema cache/.test(error.message) ? "A database update for investments has not been run yet." : error.message };
  }

  // Which plan it was. Skipped quietly until the plans database update has been run.
  await supabase.from("investments").update({ plan: v.plan, term_months: v.term_months, wht_pct: fixed ? rates.wht : null }).eq("id", data);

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
