import { createServerClient } from "@supabase/ssr";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "@/lib/supabase/env";

// The share-preview picture must be reachable without signing in, or link previews stay blank.
// The installable-app files must load before sign-in too, or the phone cannot install the app.
// The daily price refresh is called by Vercel's scheduler, which has no sign-in; the route checks CRON_SECRET itself.
const PUBLIC_PATHS = ["/login", "/auth", "/opengraph-image", "/twitter-image", "/manifest.webmanifest", "/sw.js", "/offline.html", "/icons", "/apple-icon", "/api/cron", "/register"];

// The app's own first-level addresses. Anything else with a single part, like /wendish, is a
// company's own sign-in page, which must open without signing in.
const APP_SECTIONS = new Set([
  "admin", "dashboard", "lots", "purchases", "stock", "prices", "sales", "invoices", "payments", "payroll", "expenses",
  "investors", "parties", "payback", "reports", "team", "settings", "account", "support", "no-access", "api", "preview",
]);

function isCompanyPage(pathname: string) {
  const match = /^\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/i.exec(pathname);
  return match !== null && !APP_SECTIONS.has(match[1].toLowerCase());
}

function isPublic(pathname: string) {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`)) || isCompanyPage(pathname);
}

/**
 * Runs before every page: refreshes the Supabase session cookie and sends
 * anyone who is not signed in to /login. Fails closed: if Supabase isn't
 * configured, nothing but the login page (which explains the problem) is reachable.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const env = getSupabaseEnv();

  if (!env) {
    if (isPublic(pathname)) return NextResponse.next();
    return NextResponse.redirect(new URL("/login", request.url));
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(env.url, env.key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  // Do not put code between createServerClient and this call: it refreshes the session.
  // A brief loss of connection to Supabase must not sign anyone out, so a retryable
  // network error falls back to the saved session (the database still checks the real token).
  let user: { id: string } | null = null;
  try {
    const { data, error } = await supabase.auth.getClaims();
    if (data?.claims?.sub) user = { id: data.claims.sub };
    else if (error && isAuthRetryableFetchError(error)) user = (await supabase.auth.getSession()).data.session?.user ?? null;
  } catch (error) {
    if (isAuthRetryableFetchError(error)) user = (await supabase.auth.getSession()).data.session?.user ?? null;
  }

  if (!user && !isPublic(pathname)) {
    const url = new URL("/login", request.url);
    if (pathname !== "/") url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  if (user && pathname === "/login") {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return response;
}

export const config = {
  // Pictures and the installable-app files never need the sign-in check, so they skip it (and load faster).
  matcher: ["/((?!_next/static|_next/image|sw\\.js|offline\\.html|manifest\\.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
