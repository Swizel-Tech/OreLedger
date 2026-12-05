"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireFeature } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/types";
import { nameRule, optionalEmail, optionalPhone, optionalText } from "@/lib/validation";

const schema = z.object({
  name: nameRule("Name"),
  roles: z.array(z.enum(["customer", "supplier", "buyer", "investor", "staff", "other"])).min(1, "Tick at least one role"),
  phone: optionalPhone,
  email: optionalEmail,
  address: optionalText(),
  notes: optionalText(1000),
  is_active: z.boolean(),
});

export async function saveParty(id: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireFeature("contacts");
  const parsed = schema.safeParse({
    name: formData.get("name") ?? "",
    roles: formData.getAll("roles"),
    phone: formData.get("phone") ?? "",
    email: formData.get("email") ?? "",
    address: formData.get("address") ?? "",
    notes: formData.get("notes") ?? "",
    is_active: id ? formData.get("is_active") === "on" : true,
  });
  if (!parsed.success) {
    return { error: "Check the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  const supabase = await createClient();
  const query = id
    ? supabase.from("parties").update(parsed.data).eq("id", id).select("id")
    : supabase.from("parties").insert(parsed.data).select("id");
  const { data, error } = await query;

  if (error) return { error: error.message };
  if (!data?.length) return { error: "Not saved. This account may not have access." };

  revalidatePath("/parties");
  redirect("/parties");
}
