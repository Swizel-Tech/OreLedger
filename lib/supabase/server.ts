import "server-only";
import { createServerClient } from "@supabase/ssr";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getSupabaseEnv } from "./env";

/** Supabase client for Server Components, Server Actions and Route Handlers. */
export async function createClient() {
  // Read cookies first: this marks every caller as per-request (never prerendered at build time).
  const cookieStore = await cookies();
  const env = getSupabaseEnv();
  if (!env) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    );
  }

  return createServerClient(env.url, env.key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // The proxy refreshes the session cookie on every request, so this is safe to ignore.
        }
      },
    },
  });
}

export type SignedInUser = { id: string; email: string | null };

/**
 * Who is signed in, or null.
 *
 * The session token is checked by its signature, which does not need a round
 * trip to Supabase on every page. If Supabase cannot be reached for a moment
 * (a slow or dropped connection), the saved session is trusted for display
 * instead of sending the person back to the sign-in page; the database still
 * checks the real token on every query, so no data is exposed by this.
 */
export async function readSignedInUser(supabase: {
  auth: Pick<Awaited<ReturnType<typeof createClient>>["auth"], "getClaims" | "getSession">;
}): Promise<SignedInUser | null> {
  try {
    const { data, error } = await supabase.auth.getClaims();
    if (data?.claims?.sub) {
      return { id: data.claims.sub, email: (data.claims.email as string | undefined) ?? null };
    }
    if (error && !isAuthRetryableFetchError(error)) return null;
  } catch (error) {
    if (!isAuthRetryableFetchError(error)) return null;
  }
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  return user ? { id: user.id, email: user.email ?? null } : null;
}

export async function getSignedInUser(): Promise<SignedInUser | null> {
  if (!getSupabaseEnv()) {
    await cookies(); // keep the caller per-request even when not configured
    return null;
  }
  return readSignedInUser(await createClient());
}
