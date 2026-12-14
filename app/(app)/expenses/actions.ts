"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireFeature } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/types";
import { todayISO } from "@/lib/utils";
import { optionalText } from "@/lib/validation";

const schema = z.object({
  expense_date: z.iso.date("Enter the date").refine((d) => d <= todayISO(), "The date cannot be in the future"),
  category: z.string().trim().min(2, "Say what kind of expense it is").max(80, "Too long"),
  description: optionalText(300),
  amount: z.coerce.number("Enter the amount").positive("Must be more than 0").max(1e10, "Too large"),
  paid_to: optionalText(160),
  method: z.enum(["transfer", "cash", "pos", "cheque", "other"], "Choose how it was paid"),
  reference: optionalText(80),
  lot_id: z
    .string()
    .transform((v) => (v === "" ? null : v))
    .refine((v) => v === null || z.uuid().safeParse(v).success, "Choose from the list"),
});

export async function saveExpense(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireFeature("expenses");
  const get = (key: string) => String(formData.get(key) ?? "");
  const parsed = schema.safeParse({
    expense_date: get("expense_date"),
    // "Other" in the list sends the typed kind instead.
    category: get("category") === "other" ? get("category_other") : get("category"),
    description: get("description"),
    amount: get("amount"),
    paid_to: get("paid_to"),
    method: get("method"),
    reference: get("reference"),
    lot_id: get("lot_id"),
  });
  if (!parsed.success) return { error: "Check the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const supabase = await createClient();
  let { error } = await supabase.from("expenses").insert(parsed.data);
  if (error && /method|reference/.test(error.message)) {
    // The latest database update has not been run yet: save without the two new fields.
    const { method: _m, reference: _r, ...rest } = parsed.data;
    void _m;
    void _r;
    ({ error } = await supabase.from("expenses").insert(rest));
  }
  if (error) return { error: error.message };

  revalidatePath("/expenses");
  revalidatePath("/reports");
  return { ok: true };
}

export async function voidExpense(expenseId: string) {
  await requireFeature("expenses");
  const supabase = await createClient();
  await supabase.from("expenses").update({ voided_at: new Date().toISOString(), void_reason: "Entered in error" }).eq("id", expenseId).is("voided_at", null);
  revalidatePath("/expenses");
  revalidatePath("/reports");
  revalidatePath("/payback");
}

export async function restoreExpense(expenseId: string) {
  await requireFeature("expenses");
  const supabase = await createClient();
  await supabase.from("expenses").update({ voided_at: null, void_reason: null }).eq("id", expenseId).not("voided_at", "is", null);
  revalidatePath("/expenses");
  revalidatePath("/reports");
  revalidatePath("/payback");
}
