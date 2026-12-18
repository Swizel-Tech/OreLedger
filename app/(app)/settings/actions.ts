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
  invest_fixed_rate_min: z.coerce.number().min(0, "Cannot be negative").max(1000, "Too high"),
  invest_fixed_rate_pa: z.coerce.number().min(0, "Cannot be negative").max(1000, "Too high"),
  invest_flexible_rate_pa: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : Number(v)))
    .refine((v) => v === null || (Number.isFinite(v) && v >= 0 && v <= 1000), "Enter a valid rate"),
  invest_wht_pct: z.coerce.number().min(0, "Cannot be negative").max(100, "Cannot be more than 100"),
});


export async function saveSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireFeature("settings");
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: "Check the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  if (parsed.data.invest_fixed_rate_min > parsed.data.invest_fixed_rate_pa) {
    return { error: "Check the highlighted fields.", fieldErrors: { invest_fixed_rate_min: ["The lowest rate can't be above the highest"] } };
  }

  const supabase = await createClient();
  let { error, count } = await supabase.from("settings").update(parsed.data, { count: "exact" }).eq("id", true);
  if (error && /invest_fixed_rate_min/.test(error.message)) {
    // Only the fixed-rate range update is missing: save everything else.
    const { invest_fixed_rate_min: _m, ...rest } = parsed.data;
    void _m;
    ({ error, count } = await supabase.from("settings").update(rest, { count: "exact" }).eq("id", true));
    if (!error) {
      revalidatePath("/", "layout");
      return { error: "Saved, except the lowest fixed rate. Run the fixed rate range database update first." };
    }
  }
  if (error && /invest_/.test(error.message)) {
    // The investment plans database update has not been run yet: save everything else.
    const { invest_fixed_rate_min: _m, invest_fixed_rate_pa: _a, invest_flexible_rate_pa: _b, invest_wht_pct: _c, ...rest } = parsed.data;
    void [_m, _a, _b, _c];
    ({ error, count } = await supabase.from("settings").update(rest, { count: "exact" }).eq("id", true));
    if (!error) {
      revalidatePath("/", "layout");
      return { error: "Saved, except the investment rates. Run the investment plans database update first." };
    }
  }

  if (error) return { error: error.message };
  if (!count) return { error: "Not saved: this account doesn't have access yet (see the dashboard checklist)." };

  revalidatePath("/", "layout");
  return { ok: true };
}
