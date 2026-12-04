"use server";

import { z } from "zod";
import { createClient, getSignedInUser } from "@/lib/supabase/server";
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
