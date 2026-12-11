"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireFeature } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import type { FormState, PurchaseSummary } from "@/lib/types";
import { formatMoney, todayISO } from "@/lib/utils";
import { optionalText } from "@/lib/validation";

const paymentSchema = z.object({
  amount: z.coerce.number("Enter the amount").positive("Must be more than 0"),
  payment_date: z.iso.date("Enter the date").refine((d) => d <= todayISO(), "The date cannot be in the future"),
  method: z.enum(["transfer", "cash", "pos", "cheque", "other"], "Choose how it was paid"),
  reference: optionalText(80),
  notes: optionalText(300),
});

export async function recordPurchasePayment(purchaseId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireFeature("purchases");
  const parsed = paymentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: "Check the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  const supabase = await createClient();
  const { data } = await supabase.from("purchase_summary").select("*").eq("id", purchaseId).maybeSingle();
  const purchase = data as PurchaseSummary | null;
  if (!purchase || purchase.voided_at) return { error: "This purchase is void or missing." };
  if (parsed.data.amount > Number(purchase.balance) + 0.004) {
    return {
      error: "Check the highlighted fields.",
      fieldErrors: { amount: [`That is more than the ${formatMoney(Number(purchase.balance))} still owed`] },
    };
  }

  const { error } = await supabase.from("payments").insert({
    ...parsed.data,
    direction: "out",
    purchase_id: purchaseId,
    party_id: purchase.supplier_id,
    lot_id: purchase.lot_id,
  });
  if (error) return { error: error.message };

  revalidatePath(`/purchases/order/${purchaseId}`);
  revalidatePath("/purchases");
  revalidatePath("/payments");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function voidPurchase(purchaseId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireFeature("purchases");
  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 3) return { error: "Give a reason for voiding this purchase." };

  const supabase = await createClient();
  const { data } = await supabase.from("purchase_summary").select("paid, lot_id").eq("id", purchaseId).maybeSingle();
  if (!data) return { error: "Purchase not found." };
  if (Number(data.paid) > 0) return { error: "This purchase has payments on it. Void the payments first." };
  if (data.lot_id) return { error: "This purchase has been weighed in. Void that delivery first." };

  const { error } = await supabase
    .from("ore_purchases")
    .update({ voided_at: new Date().toISOString(), void_reason: reason })
    .eq("id", purchaseId)
    .is("voided_at", null);
  if (error) return { error: error.message };

  revalidatePath(`/purchases/order/${purchaseId}`);
  revalidatePath("/purchases");
  revalidatePath("/dashboard");
  return { ok: true };
}
