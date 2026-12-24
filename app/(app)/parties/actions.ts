"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireFeature } from "@/lib/access";
import { contactUses } from "@/lib/contacts";
import { adminConfigured, createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/types";
import { nameRule, optionalEmail, optionalPhone, optionalText } from "@/lib/validation";
import { parseReach } from "@/lib/reach";

const schema = z.object({
  name: nameRule("Name"),
  roles: z.array(z.enum(["customer", "supplier", "buyer", "investor", "staff", "other"])).min(1, "Tick at least one role"),
  phone: optionalPhone,
  email: optionalEmail,
  address: optionalText(),
  notes: optionalText(1000),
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
  });
  if (!parsed.success) {
    return { error: "Check the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }


  const reach = parseReach(formData);
  if ("error" in reach) return { error: reach.error, fieldErrors: { [reach.field]: [reach.error] } };

  const supabase = await createClient();
  const save = (row: Record<string, unknown>) => (id ? supabase.from("parties").update(row).eq("id", id).select("id") : supabase.from("parties").insert(row).select("id"));
  let { data, error } = await save({ ...parsed.data, ...reach });
  if (error && /other_phones|bank_accounts/.test(error.message)) {
    if (reach.other_phones.length || reach.bank_accounts.length) {
      return { error: "Extra phone numbers and bank accounts need the latest database update (20261219000000_more_phones_and_accounts.sql). Run it, then save again." };
    }
    ({ data, error } = await save(parsed.data));
  }

  if (error) return { error: error.message };
  if (!data?.length) return { error: "Not saved. This account may not have access." };

  revalidatePath("/parties");
  redirect("/parties");
}

export async function setPartyActive(id: string, active: boolean): Promise<FormState> {
  await requireFeature("contacts");
  const supabase = await createClient();
  const { data, error } = await supabase.from("parties").update({ is_active: active }).eq("id", id).select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "Not saved. This account may not have access." };
  revalidatePath("/parties");
  revalidatePath(`/parties/${id}`);
  return { ok: true };
}

export async function deleteParty(id: string): Promise<FormState> {
  const me = await requireFeature("manager");
  const uses = await contactUses(id);
  if (uses.length) return { error: `This contact has ${uses.join(", ")} on record, so it can't be deleted. Deactivate it instead.` };
  if (!adminConfigured()) return { error: "Deleting needs the secret key set in Vercel. Deactivate the contact instead." };
  // The secret key is not held back by the company rules, so the company is checked here.
  let removal = createAdminClient().from("parties").delete().eq("id", id);
  if (me.companyId) removal = removal.eq("company_id", me.companyId);
  const { error } = await removal;
  if (error) {
    return { error: error.code === "23503" ? "This contact is used on other records, so it can't be deleted. Deactivate it instead." : error.message };
  }
  revalidatePath("/parties");
  redirect("/parties");
}
