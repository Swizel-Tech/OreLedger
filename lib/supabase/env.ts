/**
 * Supabase connection details, read from environment variables.
 * Locally they come from `.env.local`; on Vercel from Project Settings → Environment Variables.
 * The key is the project's publishable key (older projects call it the "anon" key).
 */
export function getSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return { url, key };
}
