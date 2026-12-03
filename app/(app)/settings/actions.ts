"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const optionalText = z
  .string()
  .trim()
  .max(300)
  .transform((v) => (v === "" ? null : v));

const schema = z.object({
  business_name: z.string().trim().min(1, "Business name is required").max(120),
  legal_name: optionalText,
  rc_number: optionalText,
  address: optionalText,
  phone: optionalText,
  email: z
    .string()
    .trim()
    .max(200)
    .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email")
    .transform((v) => (v === "" ? null : v)),
  bank_name: optionalText,
  account_name: optionalText,
  account_number: optionalText,
  default_separation_rate_per_tonne: z.coerce.number().min(0, "Cannot be negative"),
  weight_tolerance_pct: z.coerce.number().min(0).max(100, "Must be between 0 and 100"),
  invoice_footer: optionalText,
});

export type SettingsState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string[]> };

export async function saveSettings(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: "Check the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  const supabase = await createClient();
  const { error, count } = await supabase
    .from("settings")
    .update(parsed.data, { count: "exact" })
    .eq("id", true);

  if (error) return { error: error.message };
  if (!count) return { error: "Not saved: this account doesn't have access yet (see the dashboard checklist)." };

  revalidatePath("/", "layout");
  return { ok: true };
}
