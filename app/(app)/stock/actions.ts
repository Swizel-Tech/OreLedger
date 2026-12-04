"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/types";

const schema = z.object({
  adj_date: z.iso.date("Enter the date"),
  mineral_id: z.uuid("Choose the mineral"),
  direction: z.enum(["add", "remove"]),
  weight_kg: z.coerce.number("Enter the weight").positive("Must be more than 0"),
  reason: z.string().trim().min(3, "Say why the stock is being adjusted").max(300),
});

export async function addAdjustment(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: "Check the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }
  const { direction, weight_kg, ...rest } = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase
    .from("stock_adjustments")
    .insert({ ...rest, weight_kg: direction === "add" ? weight_kg : -weight_kg });
  if (error) return { error: error.message };

  revalidatePath("/stock");
  return { ok: true };
}
