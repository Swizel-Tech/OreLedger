"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  BarChart3,
  Boxes,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt,
  Settings,
  ShoppingCart,
  Truck,
  Users,
  Wallet,
  X,
  Handshake,
  type LucideIcon,
} from "lucide-react";
import { appConfig, navItems, type NavItem } from "@/config/app";
import { BrandName } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

const icons: Record<string, LucideIcon> = {
  "/dashboard": LayoutDashboard,
  "/lots": Truck,
  "/purchases": ShoppingCart,
  "/stock": Boxes,
  "/sales": Handshake,
  "/invoices": FileText,
  "/payments": ArrowLeftRight,
  "/expenses": Receipt,
  "/investors": Wallet,
  "/parties": Users,
  "/reports": BarChart3,
  "/settings": Settings,
};

const groups: NavItem["group"][] = ["Operations", "Money", "Investors", "Admin"];

function Nav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-5">
      {groups.map((group) => (
        <div key={group}>
          <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-side-muted">
            {group}
          </p>
          <ul className="flex flex-col gap-0.5">
            {navItems
              .filter((item) => item.group === group)
              .map((item) => {
                const Icon = icons[item.href] ?? LayoutDashboard;
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors",
                        active
                          ? "bg-side-active font-medium text-white"
                          : "text-side-ink/85 hover:bg-side-active/60 hover:text-white",
                      )}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function SignOut({ email }: { email: string }) {
  return (
    <form action="/auth/signout" method="post" className="border-t border-white/10 pt-4">
      <p className="truncate px-3 text-xs text-side-muted" title={email}>
        Signed in as {email}
      </p>
      <button
        type="submit"
        className="mt-2 flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm text-side-ink/85 hover:bg-side-active/60 hover:text-white"
      >
        <LogOut className="size-4" aria-hidden="true" /> Sign out
      </button>
    </form>
  );
}

export function AppShell({ email, children }: { email: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-dvh lg:pl-64">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col gap-6 overflow-y-auto bg-side px-3 py-5 text-side-ink lg:flex">
        <Link href="/dashboard" className="px-3 text-white">
          <BrandName />
        </Link>
        <div className="flex-1">
          <Nav />
        </div>
        <SignOut email={email} />
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-black/50"
            onClick={() => setOpen(false)}
          />
          <aside className="relative flex h-full w-72 flex-col gap-6 overflow-y-auto bg-side px-3 py-5 text-side-ink">
            <div className="flex items-center justify-between px-3 text-white">
              <BrandName />
              <button type="button" onClick={() => setOpen(false)} aria-label="Close menu">
                <X className="size-5" />
              </button>
            </div>
            <div className="flex-1">
              <Nav onNavigate={() => setOpen(false)} />
            </div>
            <SignOut email={email} />
          </aside>
        </div>
      )}

      {/* Sticky top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur lg:px-8">
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="rounded-md p-1.5 text-ink lg:hidden"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="size-5" />
          </button>
          <span className="text-sm text-muted">
            <span className="font-medium text-ink">{appConfig.ownerLabel}</span> workspace
          </span>
        </div>
        <ThemeToggle />
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-6 lg:px-8 lg:py-8">{children}</main>
    </div>
  );
}
