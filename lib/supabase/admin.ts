import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "./env";

function secretKey() {
  return process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || null;
}

/** True when the server has the secret key it needs to create and manage sign-ins. */
export function adminConfigured() {
  return Boolean(getSupabaseEnv() && secretKey());
}

/**
 * Supabase client with full rights, for creating staff sign-ins.
 * Server only. Every caller must check `requireFeature("manager")` first.
 */
export function createAdminClient() {
  const env = getSupabaseEnv();
  const key = secretKey();
  if (!env || !key) throw new Error("SUPABASE_SECRET_KEY is not set.");
  return createClient(env.url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}
