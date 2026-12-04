"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { resolveMineral } from "@/lib/minerals";
import { requireFeature } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import type { FormState, PurchaseSummary } from "@/lib/types";
import { formatMoney, todayISO } from "@/lib/utils";
import { optionalText } from "@/lib/validation";

const money = (label: string) => z.coerce.number(`Enter ${label}`).min(0, "Cannot be negative").max(1e12, "Too large");

const schema = z.object({
  purchase_date: z.iso.date("Enter the date").refine((d) => d <= todayISO(), "The date cannot be in the future"),
  supplier_id: z.string().transform((v) => (v === "" ? null : v)),
  site_location: optionalText(160),
  mineral_id: z.string().min(1, "Choose what was bought"),
  mineral_other: z.string(),
  quantity_kg: z.coerce.number("Enter the quantity").positive("Must be more than 0").max(1e7, "Check the quantity"),
  purchase_amount: money("the price paid"),
  transport_cost: money("the transport cost"),
  other_costs: money("the other costs"),
  notes: optionalText(1000),
});

export async function savePurchase(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireFeature("purchases");
  const raw = Object.fromEntries(
    ["purchase_date", "supplier_id", "site_location", "mineral_id", "mineral_other", "quantity_kg", "purchase_amount", "transport_cost", "other_costs", "notes"].map(
      (k) => [k, String(formData.get(k) ?? "")],
    ),
  );
  const parsed = schema.safeParse({
    ...raw,
    transport_cost: raw.transport_cost === "" ? "0" : raw.transport_cost,
    other_costs: raw.other_costs === "" ? "0" : raw.other_costs,
  });
  if (!parsed.success) {
    return { error: "Check the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }
  const { mineral_other, ...v } = parsed.data;

  const supabase = await createClient();
  const mineral = await resolveMineral(supabase, v.mineral_id, mineral_other, "input");
  if ("error" in mineral) {
    const key = v.mineral_id === "other" ? "mineral_other" : "mineral_id";
    return { error: "Check the highlighted fields.", fieldErrors: { [key]: [mineral.error] } };
  }

  const { data, error } = await supabase
    .from("ore_purchases")
    .insert({ ...v, mineral_id: mineral.id })
    .select("id")
    .single();
  if (error) return { error: error.message };

  revalidatePath("/purchases");
  redirect(`/purchases/${data.id}`);
}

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

  revalidatePath(`/purchases/${purchaseId}`);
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
  if (data.lot_id) return { error: "This purchase has been weighed in as a lot. Void the lot first." };

  const { error } = await supabase
    .from("ore_purchases")
    .update({ voided_at: new Date().toISOString(), void_reason: reason })
    .eq("id", purchaseId)
    .is("voided_at", null);
  if (error) return { error: error.message };

  revalidatePath(`/purchases/${purchaseId}`);
  revalidatePath("/purchases");
  revalidatePath("/dashboard");
  return { ok: true };
}
