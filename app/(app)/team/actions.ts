"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { featureKeys } from "@/config/app";
import { requireFeature } from "@/lib/access";
import { adminConfigured, createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/types";
import { nameRule } from "@/lib/validation";

const passwordRule = z.string().min(8, "Use at least 8 characters").max(72, "Too long");

const accessFields = {
  full_name: nameRule("Name"),
  role: z.enum(["staff", "admin"], "Choose the level of access"),
  permissions: z.array(z.enum(featureKeys)),
};

const createSchema = z.object({
  ...accessFields,
  email: z.email("Enter a valid email").transform((v) => v.trim().toLowerCase()),
  password: passwordRule,
});

const updateSchema = z.object({ ...accessFields, active: z.boolean() });

function read(formData: FormData) {
  return {
    full_name: formData.get("full_name") ?? "",
    role: formData.get("role") ?? "staff",
    permissions: formData.getAll("permissions"),
    email: String(formData.get("email") ?? "").trim(),
    password: formData.get("password") ?? "",
    active: formData.get("active") === "on",
  };
}

const missingKey = "Staff sign-ins cannot be created yet: the server is missing SUPABASE_SECRET_KEY. See the note at the top of the Team page.";

/** Creates the sign-in and gives it the chosen access. */
export async function createMember(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requireFeature("manager");
  const parsed = createSchema.safeParse(read(formData));
  if (!parsed.success) return { error: "Check the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  const v = parsed.data;
  if (v.role === "admin" && !me.isOwner) return { error: "Only the owner can make someone an admin." };
  if (v.role === "staff" && v.permissions.length === 0) return { error: "Switch on at least one section for this person." };
  if (!adminConfigured()) return { error: missingKey };

  const admin = createAdminClient();
  const created = await admin.auth.admin.createUser({
    email: v.email,
    password: v.password,
    email_confirm: true,
    user_metadata: { full_name: v.full_name },
  });
  if (created.error || !created.data.user) {
    const taken = /already|exists|registered/i.test(created.error?.message ?? "");
    return taken
      ? { error: "Check the highlighted fields.", fieldErrors: { email: ["This email already has a sign-in. Use a different email."] } }
      : { error: created.error?.message ?? "The sign-in could not be created." };
  }

  const userId = created.data.user.id;
  const { error } = await admin.from("app_users").insert({
    user_id: userId,
    full_name: v.full_name,
    email: v.email,
    role: v.role,
    permissions: v.role === "admin" ? [] : v.permissions,
    active: true,
    // The new person joins the company of whoever created them.
    ...(me.companyId ? { company_id: me.companyId } : {}),
  });
  if (error) {
    await admin.auth.admin.deleteUser(userId); // do not leave a sign-in with no access record
    return { error: `Not saved: ${error.message}` };
  }

  revalidatePath("/team");
  redirect("/team");
}

/** Changes a person's name, access level, sections and whether the account is on. The database enforces who may change whom. */
export async function updateMember(userId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requireFeature("manager");
  const parsed = updateSchema.safeParse(read(formData));
  if (!parsed.success) return { error: "Check the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  const v = parsed.data;
  if (v.role === "staff" && v.permissions.length === 0 && v.active) return { error: "Switch on at least one section, or switch the account off." };

  const supabase = await createClient();
  const { data: target } = await supabase.from("app_users").select("role").eq("user_id", userId).maybeSingle();
  if (!target) return { error: "This person was not found." };

  // The owner's role and your own access are fixed; only the name can change there.
  const fixed = target.role === "owner" || userId === me.userId;
  const patch = fixed
    ? { full_name: v.full_name }
    : { full_name: v.full_name, role: v.role, permissions: v.role === "admin" ? [] : v.permissions, active: v.active };

  const { data, error } = await supabase.from("app_users").update(patch).eq("user_id", userId).select("user_id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "Not saved. You may not have the right to change this account." };

  revalidatePath("/team");
  redirect("/team");
}

/** Gives a person a new temporary password. */
export async function setMemberPassword(userId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requireFeature("manager");
  const parsed = passwordRule.safeParse(formData.get("password") ?? "");
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Enter a password." };
  if (!adminConfigured()) return { error: missingKey };

  const supabase = await createClient();
  const { data: target } = await supabase.from("app_users").select("role").eq("user_id", userId).maybeSingle();
  if (!target) return { error: "This person was not found." };
  if (target.role !== "staff" && !me.isOwner) return { error: "Only the owner can reset an admin or owner password." };

  const { error } = await createAdminClient().auth.admin.updateUserById(userId, { password: parsed.data });
  if (error) return { error: error.message };
  return { ok: true };
}
