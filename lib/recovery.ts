import "server-only";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { adminConfigured, createAdminClient } from "@/lib/supabase/admin";

/** A recovery code is typed by hand, so spaces and capitals are ignored. */
export function tidyCode(code: string) {
  return code.replace(/\s+/g, "").toLowerCase();
}

/** Scrambles a code one way for storing. The code itself is never kept. */
export function hashCode(code: string) {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${scryptSync(tidyCode(code), salt, 32).toString("hex")}`;
}

export function codeMatches(code: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const want = Buffer.from(hash, "hex");
  const got = scryptSync(tidyCode(code), Buffer.from(salt, "hex"), want.length);
  return want.length === got.length && timingSafeEqual(want, got);
}

/** Whether this person has set a recovery code. Null when it cannot be checked. */
export async function hasRecoveryCode(userId: string): Promise<boolean | null> {
  if (!adminConfigured()) return null;
  const { data, error } = await createAdminClient().from("account_recovery").select("user_id").eq("user_id", userId).maybeSingle();
  return error ? null : Boolean(data);
}
