import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getCurrentUser } from "@/lib/supabase/server";

export default async function SignedInLayout({ children }: LayoutProps<"/">) {
  // The proxy already redirects signed-out visitors; this is a second check on the server.
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return <AppShell email={user.email ?? "signed-in user"}>{children}</AppShell>;
}
