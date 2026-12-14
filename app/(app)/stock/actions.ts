"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireFeature } from "@/lib/access";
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
  await requireFeature("stock");
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: "Check the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }
  const { direction, weight_kg, ...rest } = parsed.data;

  const supabase = await createClient();
  if (direction === "remove") {
    const { data: held } = await supabase.from("stock_on_hand").select("name, on_hand_kg").eq("mineral_id", rest.mineral_id).maybeSingle();
    const onHand = Number(held?.on_hand_kg ?? 0);
    if (weight_kg > onHand + 0.0005) {
      return {
        error: "Check the highlighted fields.",
        fieldErrors: {
          weight_kg: [
            onHand <= 0
              ? `There is no ${held?.name ?? "stock of this mineral"} in stock to remove`
              : `Only ${onHand.toLocaleString("en-NG")} kg is in stock`,
          ],
        },
      };
    }
  }
  const { error } = await supabase
    .from("stock_adjustments")
    .insert({ ...rest, weight_kg: direction === "add" ? weight_kg : -weight_kg });
  if (error) return { error: error.message };

  revalidatePath("/stock");
  return { ok: true };
}

/** Notes on a supplier (quality, reliability, price), kept on their contact. */
export async function saveSupplierNote(supplierId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireFeature("stock");
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 1000);
  const supabase = await createClient();
  const { data, error } = await supabase.from("parties").update({ notes: notes || null }).eq("id", supplierId).select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "Not saved. This account may not have access." };
  revalidatePath("/stock");
  revalidatePath(`/parties/${supplierId}`);
  return { ok: true };
}
