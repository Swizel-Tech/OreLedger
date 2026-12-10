"use server";

import { z } from "zod";
import { codeMatches } from "@/lib/recovery";
import { adminConfigured, createAdminClient } from "@/lib/supabase/admin";

const MAX_TRIES = 5;
const LOCK_MINUTES = 15;
const NO_MATCH = "That email and recovery code do not match. If you never set a recovery code, ask the administrator to set a new password for you.";

const schema = z
  .object({
    email: z.email("Enter the email you sign in with"),
    code: z.string().min(1, "Enter your recovery code").max(100),
    password: z.string().min(8, "Use at least 8 characters for the new password").max(72, "The new password is too long"),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "The two new passwords do not match" });

/**
 * Changes a forgotten password from the sign-in page, with no email involved.
 * The person proves who they are with the recovery code they set on their account page.
 * Five wrong codes in a row lock that account's recovery for 15 minutes. The answer is
 * the same for a wrong code and an unknown email, so it cannot be used to find accounts.
 */
export async function resetWithCode(input: { email: string; code: string; password: string; confirm: string }): Promise<{ ok?: string; error?: string }> {
  const parsed = schema.safeParse({ ...input, email: input.email.trim().toLowerCase() });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check what you typed." };
  if (!adminConfigured()) return { error: "Password reset is not switched on yet. Ask the administrator to set a new password for you." };
  const v = parsed.data;

  const admin = createAdminClient();
  const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  const user = list?.users.find((u) => (u.email ?? "").toLowerCase() === v.email);
  if (!user) return { error: NO_MATCH };

  const { data: row } = await admin.from("account_recovery").select("code_hash, failed_tries, locked_until").eq("user_id", user.id).maybeSingle();
  if (!row) return { error: NO_MATCH };
  if (row.locked_until && new Date(row.locked_until) > new Date()) {
    return { error: `Too many wrong tries. Wait ${LOCK_MINUTES} minutes and try again, or ask the administrator.` };
  }

  if (!codeMatches(v.code, row.code_hash)) {
    const tries = Number(row.failed_tries) + 1;
    const locked = tries >= MAX_TRIES;
    await admin
      .from("account_recovery")
      .update({ failed_tries: locked ? 0 : tries, locked_until: locked ? new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString() : null })
      .eq("user_id", user.id);
    return { error: locked ? `Too many wrong tries. Wait ${LOCK_MINUTES} minutes and try again, or ask the administrator.` : NO_MATCH };
  }

  const { error } = await admin.auth.admin.updateUserById(user.id, { password: v.password });
  if (error) return { error: error.message };
  await admin.from("account_recovery").update({ failed_tries: 0, locked_until: null }).eq("user_id", user.id);
  return { ok: "Password changed. Sign in with the new one." };
}
