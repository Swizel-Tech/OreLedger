import { redirect } from "next/navigation";
import { LockKeyhole } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { BrandMark } from "@/components/brand-mark";
import { CompanyOnHold } from "@/components/company-on-hold";
import { ConfirmHost } from "@/components/confirm";
import { appConfig } from "@/config/app";
import { canUse, getAccess } from "@/lib/access";
import { brandCss } from "@/lib/branding";
import { loadTicker } from "@/lib/market-prices";
import { loadNotifications, type Notifications } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";

const roleNames: Record<string, string> = { owner: "Owner", admin: "Administrator", staff: "Staff" };

/** "Engr. Tochukwu Nnamdi" -> "Tochukwu". Titles are dropped; a one-word name is kept as it is. */
function firstName(fullName: string | null | undefined, email: string | null) {
  const words = (fullName ?? "")
    .trim()
    .split(/\s+/)
    .filter((w) => w && !/^(engr|mr|mrs|ms|miss|dr|prof|chief|alhaji|hajia|sir|pastor)\.?$/i.test(w));
  if (words[0]) return words[0];
  const local = (email ?? "").split("@")[0].split(/[._-]/)[0];
  return local ? local.charAt(0).toUpperCase() + local.slice(1) : "You";
}

/** Signed in, but not on the staff list or switched off. */
function NoAccount({ email }: { email: string | null }) {
  return (
    <main className="app-backdrop grid min-h-dvh place-items-center p-6">
      <div className="glass w-full max-w-md rounded-3xl p-8 text-center">
        <BrandMark className="mx-auto size-14" />
        <span className="mx-auto mt-6 grid size-12 place-items-center rounded-2xl bg-warn/15 text-warn">
          <LockKeyhole className="size-6" aria-hidden="true" />
        </span>
        <h1 className="font-display mt-4 text-2xl font-semibold">No access yet</h1>
        <p className="mt-2 text-[15px] text-muted">
          {email ?? "This account"} is signed in, but it has not been given access to {appConfig.name}, or its access was switched off. Ask the{" "}
          {appConfig.ownerLabel} to switch it on.
        </p>
        <form action="/auth/signout" method="post" className="mt-6">
          <button type="submit" className="rounded-xl bg-brand px-4 py-2.5 text-sm font-medium text-brand-ink hover:bg-brand-strong">
            Sign out
          </button>
        </form>
      </div>
    </main>
  );
}

/** A person only gets notices for the sections they can open. */
function visibleNotices(all: Notifications, can: (href: string) => boolean): Notifications {
  return { attention: all.attention.filter((n) => can(n.href)), activity: all.activity.filter((n) => can(n.href)) };
}

export default async function SignedInLayout({ children }: LayoutProps<"/">) {
  // The proxy already redirects signed-out visitors; this is a second check on the server.
  const access = await getAccess();
  if (!access) redirect("/login");
  if (access.company && access.company.status !== "active") return <CompanyOnHold company={access.company} />;
  if (!access.role) return <NoAccount email={access.email} />;

  const supabase = await createClient();
  // The business these records belong to: its name, logo and colours. If the branding
  // database update has not been run, only the name is asked for and the standard look is used.
  let look: { business_name?: string | null; brand_logo?: string | null; brand_color?: string | null; menu_color?: string | null } | null = null;
  const branded = await supabase.from("settings").select("business_name, brand_logo, brand_color, menu_color").eq("id", true).maybeSingle();
  if (branded.error) look = (await supabase.from("settings").select("business_name").eq("id", true).maybeSingle()).data;
  else look = branded.data;
  const css = brandCss({ brandColor: look?.brand_color ?? null, menuColor: look?.menu_color ?? null });
  // Not awaited: the page shows at once and the bell fills in when its figures arrive.
  const notifications = loadNotifications(supabase).then((all) => visibleNotices(all, (href) => {
    if (href.startsWith("/invoices") || href.startsWith("/payments")) return canUse(access, "invoices");
    if (href.startsWith("/lots")) return canUse(access, "lots");
    if (href.startsWith("/purchases")) return canUse(access, "purchases");
    if (href.startsWith("/sales")) return canUse(access, "sales");
    if (href.startsWith("/stock")) return canUse(access, "stock");
    if (href.startsWith("/investors")) return canUse(access, "investors");
    return true;
  }));

  const today = new Intl.DateTimeFormat(appConfig.locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: appConfig.timeZone,
  }).format(new Date());

  return (
    <AppShell
      person={{ name: firstName(access.fullName, access.email), role: roleNames[access.role] }}
      company={look?.business_name ?? null}
      logo={look?.brand_logo ?? null}
      allowed={access.allowed}
      isManager={access.isManager}
      isPlatformAdmin={access.isPlatformAdmin}
      today={today}
      notifications={notifications}
      // Not awaited either: the price strip slides in once its figures arrive.
      ticker={loadTicker(supabase)}
    >
      {/* This company's colours, laid over the standard ones. */}
      {css && <style dangerouslySetInnerHTML={{ __html: css }} />}
      {children}
      <ConfirmHost />
    </AppShell>
  );
}
