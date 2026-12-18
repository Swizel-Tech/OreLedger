"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sendAlert } from "@/lib/email";
import { requireFeature } from "@/lib/access";
import { resolveContact } from "@/lib/contacts";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/types";
import { formatMoney, todayISO } from "@/lib/utils";
import { optionalText } from "@/lib/validation";

const schema = z.object({
  sale_date: z.iso.date("Enter the date").refine((d) => d <= todayISO(), "The date cannot be in the future"),
  notes: optionalText(500),
  items: z
    .array(
      z
        .object({
          // A mineral from Wendish stock, or another material typed by name (not taken from stock).
          mineral_id: z.union([z.uuid(), z.literal("")]).transform((v) => v || null),
          description: z.string().trim().max(120, "The material name is too long").default(""),
          weight_kg: z.coerce.number().positive("Weight must be more than 0"),
          price_per_kg: z.coerce.number().positive("Enter a price on every line"),
        })
        .refine((v) => v.mineral_id || v.description.length >= 2, "Choose a material on every line, or type its name"),
    )
    .min(1, "Add at least one item"),
});

export async function saveSale(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireFeature("sales");
  let items: unknown = [];
  try {
    items = JSON.parse(String(formData.get("items") ?? "[]"));
  } catch {
    return { error: "The sale lines could not be read. Try again." };
  }
  const parsed = schema.safeParse({
    sale_date: String(formData.get("sale_date") ?? ""),
    notes: String(formData.get("notes") ?? ""),
    items,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }
  const v = parsed.data;

  const supabase = await createClient();
  // The buyer: picked from contacts, or typed in and added to them now.
  const buyer = await resolveContact(supabase, formData, "buyer_id", "buyer", { required: true, missing: "Pick the buyer or type their name" });
  if ("error" in buyer) return { error: "Check the highlighted fields.", fieldErrors: { [buyer.field]: [buyer.error] } };
  const { data, error } = await supabase.rpc("create_sale", {
    p_buyer: buyer.id,
    p_date: v.sale_date,
    p_notes: v.notes,
    p_items: v.items.map((i) => (i.mineral_id ? { mineral_id: i.mineral_id, weight_kg: i.weight_kg, price_per_kg: i.price_per_kg } : { description: i.description, weight_kg: i.weight_kg, price_per_kg: i.price_per_kg })),
  });
  if (error) {
    const other = v.items.some((i) => !i.mineral_id);
    return { error: other && /mineral_id|null value/.test(error.message) ? "Selling other materials needs the latest database update (20261217000000_sale_other_materials.sql). Run it, then try again." : error.message };
  }

  const total = v.items.reduce((sum, i) => sum + Math.round(i.weight_kg * i.price_per_kg * 100) / 100, 0);
  const kg = v.items.reduce((sum, i) => sum + i.weight_kg, 0);
  sendAlert(supabase, {
    subject: `Sale recorded: ${formatMoney(total)}`,
    heading: "Stock sold",
    facts: [
      ["Value", formatMoney(total)],
      ["Weight", `${kg.toLocaleString("en-NG")} kg`],
    ],
    path: `/invoices/${data}`,
    linkLabel: "Open the sales invoice",
  });

  revalidatePath("/sales");
  revalidatePath("/invoices");
  revalidatePath("/stock");
  revalidatePath("/dashboard");
  redirect(`/invoices/${data}`);
}
