import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { appConfig } from "@/config/app";
import { loadNotifications } from "@/lib/notifications";
import { createClient, getSignedInUser } from "@/lib/supabase/server";

const roleNames: Record<string, string> = { owner: "Owner", admin: "Administrator", clerk: "Clerk" };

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

export default async function SignedInLayout({ children }: LayoutProps<"/">) {
  // The proxy already redirects signed-out visitors; this is a second check on the server.
  const user = await getSignedInUser();
  if (!user) redirect("/login");

  const supabase = await createClient();
  const [{ data: profile }, notifications] = await Promise.all([
    supabase.from("app_users").select("full_name, role").eq("user_id", user.id).maybeSingle(),
    loadNotifications(supabase),
  ]);

  const today = new Intl.DateTimeFormat(appConfig.locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: appConfig.timeZone,
  }).format(new Date());

  return (
    <AppShell
      person={{ name: firstName(profile?.full_name, user.email), role: roleNames[profile?.role ?? ""] ?? "No access yet" }}
      today={today}
      notifications={notifications}
    >
      {children}
    </AppShell>
  );
}
