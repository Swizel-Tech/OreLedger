"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireFeature } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/types";
import { nameRule } from "@/lib/validation";

const optionalText = z
  .string()
  .trim()
  .max(300)
  .transform((v) => (v === "" ? null : v));

const schema = z.object({
  business_name: nameRule("Business name"),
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
  monthly_target_tonnes: z.coerce.number().min(0, "Cannot be negative").max(100000, "Too large"),
  weight_tolerance_pct: z.coerce.number().min(0).max(100, "Must be between 0 and 100"),
  invoice_footer: optionalText,
  alert_email: z
    .string()
    .trim()
    .max(300)
    .refine(
      (v) => v === "" || v.split(/[,;\s]+/).filter(Boolean).every((e) => z.email().safeParse(e).success),
      "Enter valid email addresses, separated by commas",
    )
    .transform((v) => (v === "" ? null : v.split(/[,;\s]+/).filter(Boolean).join(", "))),
  alerts_enabled: z.boolean(),
});


export async function saveSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireFeature("settings");
  const parsed = schema.safeParse({ ...Object.fromEntries(formData), alerts_enabled: formData.get("alerts_enabled") === "on" });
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
