"use server";

import { revalidatePath } from "next/cache";
import { requireFeature } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/types";

const allowed = ["active", "suspended", "rejected"] as const;

/** Approve, reject, switch off or bring back a company. The database checks again that this is a Mineralserv admin. */
export async function setCompanyStatus(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireFeature("platform");
  const company = String(formData.get("company") ?? "");
  const status = String(formData.get("status") ?? "") as (typeof allowed)[number];
  const reason = String(formData.get("reason") ?? "").trim();
  if (!company || !allowed.includes(status)) return { error: "Something was missing. Reload the page and try again." };
  if (status !== "active" && reason.length < 3) return { error: "Give a reason. The company will see it when they sign in." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("platform_set_company_status", { p_company: company, p_status: status, p_reason: status === "active" ? null : reason });
  if (error) return { error: error.message };
  revalidatePath("/admin", "layout");
  return { ok: true };
}

/** A message from Mineralserv to a company. Its owner and admins see it under Help & support. */
export async function sendPlatformMessage(_prev: FormState, formData: FormData): Promise<FormState> {
  const access = await requireFeature("platform");
  const company = String(formData.get("company") ?? "");
  const body = String(formData.get("body") ?? "").trim();
  if (!company) return { error: "Something was missing. Reload the page and try again." };
  if (body.length < 1) return { error: "Write a message first." };
  if (body.length > 4000) return { error: "That is too long. Keep it under 4,000 characters." };

  const supabase = await createClient();
  const { error } = await supabase.from("support_messages").insert({ company_id: company, from_platform: true, author_name: access.fullName ?? "Mineralserv", body });
  if (error) return { error: error.message };
  revalidatePath("/admin", "layout");
  return { ok: true };
}
