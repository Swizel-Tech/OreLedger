"use server";

import { z } from "zod";
import { createClient, getSignedInUser } from "@/lib/supabase/server";
import { hashCode, tidyCode } from "@/lib/recovery";
import { adminConfigured, createAdminClient } from "@/lib/supabase/admin";
import type { FormState } from "@/lib/types";

const schema = z
  .object({ password: z.string().min(8, "Use at least 8 characters").max(72, "Too long"), confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "The two passwords do not match" });

export async function changePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await getSignedInUser())) return { error: "Sign in again." };
  const parsed = schema.safeParse({ password: formData.get("password") ?? "", confirm: formData.get("confirm") ?? "" });
  if (!parsed.success) return { error: "Check the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: error.message };
  return { ok: true };
}

const codeSchema = z
  .object({
    code: z.string().transform(tidyCode).pipe(z.string().min(6, "Use at least 6 letters or numbers").max(60, "Too long")),
    confirm: z.string().transform(tidyCode),
  })
  .refine((v) => v.code === v.confirm, { path: ["confirm"], message: "The two codes do not match" });

/** Sets or replaces the signed-in person's recovery code, used if they forget their password. */
export async function setRecoveryCode(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getSignedInUser();
  if (!user) return { error: "Sign in again." };
  const parsed = codeSchema.safeParse({ code: String(formData.get("code") ?? ""), confirm: String(formData.get("confirm") ?? "") });
  if (!parsed.success) return { error: "Check the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  if (!adminConfigured()) return { error: "Recovery codes are not switched on yet: the server is missing SUPABASE_SECRET_KEY." };

  const { error } = await createAdminClient()
    .from("account_recovery")
    .upsert({ user_id: user.id, code_hash: hashCode(parsed.data.code), failed_tries: 0, locked_until: null, updated_at: new Date().toISOString() });
  if (error) return { error: /account_recovery/.test(error.message) ? "Recovery codes need the latest database update. Run it, then try again." : error.message };
  return { ok: true };
}
