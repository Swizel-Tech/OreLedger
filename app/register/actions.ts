"use server";

import { z } from "zod";
import { adminConfigured, createAdminClient } from "@/lib/supabase/admin";
import type { FormState } from "@/lib/types";
import { nameRule } from "@/lib/validation";

const schema = z
  .object({
    company: nameRule("Business name"),
    shed_address: z.string().trim().min(5, "Say where the shed is").max(300, "Too long"),
    contact_name: nameRule("Your name"),
    phone: z
      .string()
      .trim()
      .transform((v) => v.replace(/[\s()-]/g, ""))
      .refine((v) => /^\+?\d{10,15}$/.test(v), "Enter a phone number, e.g. 0803 123 4567"),
    email: z.email("Enter a valid email").transform((v) => v.trim().toLowerCase()),
    password: z.string().min(8, "Use at least 8 characters").max(72, "Too long"),
    confirm: z.string(),
    notes: z.string().trim().max(500, "Too long"),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "The two passwords do not match" });

/** How many registrations may wait at once before new ones are paused. Stops a script from flooding the approval list. */
const MOST_WAITING = 40;

/**
 * Registers a business: a company that waits for approval, and its owner's
 * sign-in. Nothing in the app opens for them until a platform admin approves.
 * Runs with the server's secret key, since the visitor is not signed in.
 */
export async function registerCompany(_prev: FormState, formData: FormData): Promise<FormState> {
  const get = (key: string) => String(formData.get(key) ?? "");
  // A field people never see. Scripts that fill in every box give themselves away.
  if (get("website") !== "") return { ok: true };

  const parsed = schema.safeParse({
    company: get("company"),
    shed_address: get("shed_address"),
    contact_name: get("contact_name"),
    phone: get("phone"),
    email: get("email"),
    password: get("password"),
    confirm: get("confirm"),
    notes: get("notes"),
  });
  if (!parsed.success) return { error: "Check the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  const v = parsed.data;
  if (!adminConfigured()) return { error: "Registration is not switched on yet. Please try again later." };

  const admin = createAdminClient();
  const waiting = await admin.from("companies").select("id", { count: "exact", head: true }).eq("status", "pending");
  if (waiting.error) return { error: "Registration is not switched on yet. Please try again later." };
  if ((waiting.count ?? 0) >= MOST_WAITING) return { error: "Many registrations are waiting for approval right now. Please try again tomorrow." };

  // The sign-in first: it is what tells us whether the email is already in use.
  const created = await admin.auth.admin.createUser({ email: v.email, password: v.password, email_confirm: true, user_metadata: { full_name: v.contact_name } });
  if (created.error || !created.data.user) {
    const taken = /already|exists|registered/i.test(created.error?.message ?? "");
    return taken
      ? { error: "Check the highlighted fields.", fieldErrors: { email: ["This email already has a sign-in. Sign in, or use a different email."] } }
      : { error: created.error?.message ?? "The sign-in could not be created. Please try again." };
  }
  const userId = created.data.user.id;

  const company = await admin
    .from("companies")
    .insert({ name: v.company, contact_name: v.contact_name, contact_phone: v.phone, contact_email: v.email, shed_address: v.shed_address, notes: v.notes || null })
    .select("id")
    .single();
  if (company.error || !company.data) {
    await admin.auth.admin.deleteUser(userId); // leave nothing half-made
    return { error: "The registration could not be saved. Please try again." };
  }

  const member = await admin.from("app_users").insert({ user_id: userId, company_id: company.data.id, full_name: v.contact_name, email: v.email, role: "owner", permissions: [], active: true });
  if (member.error) {
    await admin.auth.admin.deleteUser(userId);
    await admin.from("companies").update({ status: "rejected", status_reason: "Registration did not complete." }).eq("id", company.data.id);
    return { error: "The registration could not be saved. Please try again." };
  }

  return { ok: true };
}
