import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, LogOut } from "lucide-react";
import { BrandMark, BrandWordmark } from "@/components/brand-mark";
import { ConfirmHost } from "@/components/confirm";
import { ThemeToggle } from "@/components/theme-toggle";
import { appConfig } from "@/config/app";
import { requireFeature } from "@/lib/access";
import type { CompanyRow } from "@/lib/platform";
import { createClient } from "@/lib/supabase/server";
import { AdminNav } from "./admin-nav";

export const metadata: Metadata = { title: { default: `Admin · ${appConfig.name}`, template: `%s · ${appConfig.name} admin` } };

/**
 * The Mineralserv admin area: every company on the platform. It has its own
 * frame, in Mineralserv's look, so it is never mistaken for a company's shed.
 * Only Mineralserv admins get in; everyone else is sent away.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const access = await requireFeature("platform");
  const supabase = await createClient();
  const { data } = await supabase.rpc("platform_overview");
  const rows = (data ?? []) as CompanyRow[];
  const waiting = rows.filter((c) => c.status === "pending").length;
  const unread = rows.filter((c) => Number(c.unread) > 0).length;

  return (
    <div className="app-backdrop min-h-dvh">
      <header className="glass-bar safe-x sticky top-0 z-30 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 lg:px-8">
        <div className="flex items-center gap-3">
          <BrandMark className="size-9" />
          <span className="leading-none">
            <BrandWordmark className="h-[15px] text-ink" />
            <span className="mt-1.5 block text-[11px] font-semibold uppercase tracking-wide text-brand">Admin</span>
          </span>
        </div>
        <AdminNav waiting={waiting} unread={unread} />
        <div className="flex items-center gap-2">
          <Link href="/dashboard" className="glass inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition hover:brightness-105">
            <ArrowLeft className="size-4" aria-hidden="true" /> <span className="hidden sm:inline">Back to</span> {access.company?.name ?? "my shed"}
          </Link>
          <ThemeToggle />
          <form action="/auth/signout" method="post">
            <button type="submit" aria-label="Sign out" title="Sign out" className="grid size-9 place-items-center rounded-full border border-line bg-surface text-muted transition hover:text-ink">
              <LogOut className="size-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      </header>
      <main className="safe-x mx-auto w-full max-w-6xl pb-16 pt-6 lg:px-8 lg:pt-8">{children}</main>
      <ConfirmHost />
    </div>
  );
}
