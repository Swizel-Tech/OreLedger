"use server";

import { revalidatePath } from "next/cache";
import { requireFeature } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/types";

/** A message from this company to Mineralserv. Owner and admins only. */
export async function sendSupportMessage(_prev: FormState, formData: FormData): Promise<FormState> {
  const access = await requireFeature("manager");
  const body = String(formData.get("body") ?? "").trim();
  if (body.length < 1) return { error: "Write a message first." };
  if (body.length > 4000) return { error: "That is too long. Keep it under 4,000 characters." };
  if (!access.companyId) return { error: "Messages need the latest database update first." };

  const supabase = await createClient();
  const { error } = await supabase.from("support_messages").insert({ company_id: access.companyId, from_platform: false, author_name: access.fullName ?? access.email ?? "Owner", body });
  if (error) return { error: /support_messages|schema cache/i.test(error.message) ? "Messages need the latest database update first." : error.message };
  revalidatePath("/support");
  return { ok: true };
}
