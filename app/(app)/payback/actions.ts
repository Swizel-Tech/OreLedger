"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireFeature } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/types";
import { todayISO } from "@/lib/utils";
import { optionalText } from "@/lib/validation";

const schema = z.object({
  spent_on: z.iso.date("Enter the date").refine((d) => d <= todayISO(), "The date cannot be in the future"),
  description: z.string().trim().min(2, "Say what it was for").max(160, "Too long"),
  amount: z.coerce.number("Enter the amount").positive("Must be more than 0").max(1e12, "Too large"),
  notes: optionalText(300),
});

function refresh() {
  revalidatePath("/payback");
  revalidatePath("/dashboard");
}

export async function saveCapital(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireFeature("reports");
  const get = (key: string) => String(formData.get(key) ?? "");
  const parsed = schema.safeParse({
    spent_on: get("spent_on"),
    description: get("description") === "other" ? get("description_other") : get("description"),
    amount: get("amount"),
    notes: get("notes"),
  });
  if (!parsed.success) return { error: "Check the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  const supabase = await createClient();
  const { error } = await supabase.from("capital_spend").insert(parsed.data);
  if (error) return { error: error.message };
  refresh();
  return { ok: true };
}

export async function voidCapital(id: string) {
  await requireFeature("reports");
  const supabase = await createClient();
  await supabase.from("capital_spend").update({ voided_at: new Date().toISOString(), void_reason: "Entered in error" }).eq("id", id).is("voided_at", null);
  refresh();
}

export async function setCountingFrom(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireFeature("reports");
  const raw = String(formData.get("payback_from") ?? "");
  const value = raw === "" ? null : raw;
  if (value && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value > todayISO())) return { error: "Choose a date that isn't in the future." };
  const supabase = await createClient();
  const { error } = await supabase.from("settings").update({ payback_from: value }).eq("id", true);
  if (error) return { error: /permission|policy/i.test(error.message) ? "Only someone with Settings access can change this." : error.message };
  refresh();
  return { ok: true };
}
