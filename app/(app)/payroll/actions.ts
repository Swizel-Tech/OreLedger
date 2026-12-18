"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireFeature } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/types";
import { todayISO } from "@/lib/utils";
import { nameRule, optionalPhone, optionalText } from "@/lib/validation";
import { parseReach } from "@/lib/reach";

const method = z.enum(["transfer", "cash", "pos", "cheque", "other"], "Choose how it was paid");
const pastDate = (message: string) => z.iso.date(message).refine((d) => d <= todayISO(), "The date cannot be in the future");
const optionalDate = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .refine((v) => v === null || z.iso.date().safeParse(v).success, "Enter a valid date");
const optionalTime = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .refine((v) => v === null || /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(v), "Enter a valid time");
const fail = (error: z.ZodError): FormState => ({ error: "Check the highlighted fields.", fieldErrors: z.flattenError(error).fieldErrors });
const field = (formData: FormData, key: string) => String(formData.get(key) ?? "");

function refresh() {
  revalidatePath("/payroll", "layout");
  revalidatePath("/dashboard");
}

const staffSchema = z.object({
  full_name: nameRule("Name"),
  job_title: optionalText(120),
  phone: optionalPhone,
  monthly_salary: z.coerce.number("Enter the monthly salary").min(0, "Cannot be negative").max(1e9, "Too large"),
  start_date: optionalDate,
  notes: optionalText(500),
  active: z.boolean(),
});

export async function saveStaff(id: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireFeature("payroll");
  const parsed = staffSchema.safeParse({
    full_name: field(formData, "full_name"),
    job_title: field(formData, "job_title"),
    phone: field(formData, "phone"),
    monthly_salary: field(formData, "monthly_salary"),
    start_date: field(formData, "start_date"),
    notes: field(formData, "notes"),
    active: id ? formData.get("active") === "on" : true,
  });
  if (!parsed.success) return fail(parsed.error);

  const reach = parseReach(formData);
  if ("error" in reach) return { error: reach.error, fieldErrors: { [reach.field]: [reach.error] } };

  const supabase = await createClient();
  const save = (row: Record<string, unknown>) => (id ? supabase.from("staff").update(row).eq("id", id).select("id") : supabase.from("staff").insert(row).select("id"));
  let { data, error } = await save({ ...parsed.data, ...reach });
  if (error && /other_phones|bank_accounts/.test(error.message)) {
    if (reach.other_phones.length || reach.bank_accounts.length) {
      return { error: "Extra phone numbers and bank accounts need the latest database update (20261219000000_more_phones_and_accounts.sql). Run it, then save again." };
    }
    ({ data, error } = await save(parsed.data));
  }
  if (error) return { error: error.message };
  if (!data?.length) return { error: "Not saved. This account may not have access." };

  refresh();
  redirect(id ? `/payroll/staff/${id}` : "/payroll");
}

const paySchema = z.object({
  period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Choose the month"),
  kind: z.enum(["salary", "advance", "bonus"]),
  amount: z.coerce.number("Enter the amount").positive("Must be more than 0").max(1e9, "Too large"),
  payment_date: pastDate("Enter the date"),
  method,
  reference: optionalText(80),
  notes: optionalText(300),
});

export async function paySalary(staffId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireFeature("payroll");
  const parsed = paySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.from("salary_payments").insert({ ...parsed.data, period: `${parsed.data.period}-01`, staff_id: staffId });
  if (error) return { error: error.message };

  refresh();
  return { ok: true };
}

export async function voidSalaryPayment(paymentId: string, formData: FormData) {
  await requireFeature("payroll");
  const reason = field(formData, "reason").trim() || "Entered in error";
  const supabase = await createClient();
  await supabase.from("salary_payments").update({ voided_at: new Date().toISOString(), void_reason: reason }).eq("id", paymentId).is("voided_at", null);
  refresh();
}

const labourSchema = z.object({
  work_date: pastDate("Enter the date"),
  worker_name: nameRule("Name"),
  phone: optionalPhone,
  task: z.string().trim().min(2, "Say what they were paid for").max(200, "Too long"),
  lot_id: z
    .string()
    .transform((v) => (v === "" ? null : v))
    .refine((v) => v === null || z.uuid().safeParse(v).success, "Choose from the list"),
  time_in: optionalTime,
  time_out: optionalTime,
  amount: z.coerce.number("Enter the amount").positive("Must be more than 0").max(1e8, "Too large"),
  method,
  paid_by: optionalText(160),
  notes: optionalText(300),
});

export async function addLabourEntry(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireFeature("payroll");
  // Paid by the tonne: the wage is the rate times the tonnes, worked out here so it can't be typed wrong.
  let perTonne: { tonnes: number; rate_per_tonne: number } | null = null;
  if (field(formData, "pay_basis") === "tonne") {
    const rate = Number(field(formData, "rate_per_tonne"));
    const tonnes = Number(field(formData, "tonnes"));
    const errs: Record<string, string[]> = {};
    if (!(rate > 0) || rate > 1e8) errs.rate_per_tonne = ["Enter the rate per tonne"];
    if (!(tonnes > 0) || tonnes > 100000) errs.tonnes = ["Enter the tonnes"];
    if (Object.keys(errs).length) return { error: "Check the highlighted fields.", fieldErrors: errs };
    perTonne = { tonnes: Math.round(tonnes * 1000) / 1000, rate_per_tonne: Math.round(rate * 100) / 100 };
  }

  const perTonneAmount = perTonne ? String(Math.round(perTonne.rate_per_tonne * perTonne.tonnes * 100) / 100) : null;
  const parsed = labourSchema.safeParse({
    work_date: field(formData, "work_date"),
    worker_name: field(formData, "worker_name"),
    phone: field(formData, "phone"),
    // "Other" in the list sends the typed description instead.
    task: field(formData, "task") === "other" ? field(formData, "task_other") : field(formData, "task"),
    lot_id: field(formData, "lot_id"),
    time_in: field(formData, "time_in"),
    time_out: field(formData, "time_out"),
    amount: perTonneAmount ?? field(formData, "amount"),
    method: field(formData, "method"),
    paid_by: field(formData, "paid_by"),
    notes: field(formData, "notes"),
  });
  if (!parsed.success) return fail(parsed.error);
  const v = parsed.data;
  if (v.time_in && v.time_out && v.time_out <= v.time_in) {
    return { error: "Check the highlighted fields.", fieldErrors: { time_out: ["Time out must be after time in"] } };
  }

  const supabase = await createClient();
  const row = perTonne ? { ...v, ...perTonne } : v;
  let { error } = await supabase.from("labour_entries").insert(row);
  if (error && perTonne && /tonnes|rate_per_tonne/.test(error.message)) {
    // The per-tonne database update has not been run yet: keep the working in the note.
    const note = `${perTonne.tonnes} t at ₦${perTonne.rate_per_tonne.toLocaleString("en-NG")}/t`;
    ({ error } = await supabase.from("labour_entries").insert({ ...v, notes: v.notes ? `${note}. ${v.notes}` : note }));
  }
  if (error && /paid_by/.test(error.message)) {
    // The "paid by" database update has not been run yet: save the entry without it.
    const { paid_by: _unused, ...rest } = v;
    void _unused;
    ({ error } = await supabase.from("labour_entries").insert(rest));
  }
  if (error) return { error: error.message };

  refresh();
  return { ok: true };
}

export async function voidLabourEntry(entryId: string, formData: FormData) {
  await requireFeature("payroll");
  const reason = field(formData, "reason").trim() || "Entered in error";
  const supabase = await createClient();
  await supabase.from("labour_entries").update({ voided_at: new Date().toISOString(), void_reason: reason }).eq("id", entryId).is("voided_at", null);
  refresh();
}
