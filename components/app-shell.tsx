"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  BarChart3,
  Boxes,
  FileText,
  Handshake,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Receipt,
  Settings,
  ShoppingCart,
  Truck,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { navItems, type NavItem } from "@/config/app";
import { BrandName } from "@/components/brand-mark";
import { NotificationBell } from "@/components/notification-bell";
import { ThemeToggle } from "@/components/theme-toggle";
import type { Notifications } from "@/lib/notifications";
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

/** Build phases already live. Pages from later phases are marked "Soon" in the menu. */
const LIVE_PHASE = 1;
const groups: NavItem["group"][] = ["Operations", "Money", "Investors", "Admin"];

type Person = { name: string; role: string };

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function Nav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-5">
      {groups.map((group) => (
        <div key={group}>
          <p className="px-3 pb-1.5 text-xs font-medium text-side-muted">{group}</p>
          <ul className="flex flex-col gap-0.5">
            {navItems
              .filter((item) => item.group === group)
              .map((item) => {
                const Icon = icons[item.href] ?? LayoutDashboard;
                const active = isActive(pathname, item.href);
                const soon = item.phase > LIVE_PHASE && item.href !== "/dashboard";
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors",
                        active ? "bg-white/10 font-medium text-white" : "text-side-ink/80 hover:bg-white/5 hover:text-white",
                      )}
                    >
                      {active && <span aria-hidden="true" className="absolute inset-y-2 left-0 w-1 rounded-full bg-highlight" />}
                      <span
                        className={cn(
                          "grid size-7 shrink-0 place-items-center rounded-lg transition-colors",
                          active ? "bg-highlight text-[#0b2545]" : "bg-white/5 text-side-ink/80 group-hover:text-white",
                        )}
                      >
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                      <span className="flex-1 truncate">{item.label}</span>
                      {soon && <span className="rounded-full bg-white/8 px-1.5 py-0.5 text-[10px] font-medium text-side-muted">Soon</span>}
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

function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("font-display grid size-9 shrink-0 place-items-center rounded-full bg-highlight text-base font-semibold text-[#0b2545]", className)}
    >
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

function PersonCard({ person }: { person: Person }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white/5 p-2.5">
      <Avatar name={person.name} />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate text-sm font-semibold text-white">{person.name}</p>
        <p className="text-xs text-side-muted">{person.role}</p>
      </div>
      <form action="/auth/signout" method="post">
        <button
          type="submit"
          aria-label="Sign out"
          title="Sign out"
          className="grid size-9 place-items-center rounded-xl text-side-ink/80 transition hover:bg-white/10 hover:text-white"
        >
          <LogOut className="size-4" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}

function Sidebar({ person, onNavigate, onClose }: { person: Person; onNavigate?: () => void; onClose?: () => void }) {
  return (
    <>
      <div className="flex items-center justify-between gap-2 px-2">
        <Link href="/dashboard" onClick={onNavigate} className="min-w-0 rounded-xl">
          <BrandName />
        </Link>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Close menu" className="grid size-9 place-items-center rounded-xl text-white hover:bg-white/10">
            <X className="size-5" />
          </button>
        )}
      </div>
      <div className="-mx-1 flex-1 overflow-y-auto px-1">
        <Nav onNavigate={onNavigate} />
      </div>
      <PersonCard person={person} />
    </>
  );
}

export function AppShell({
  person,
  today,
  notifications,
  children,
}: {
  person: Person;
  today: string;
  notifications: Notifications;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const section = navItems.find((item) => isActive(pathname, item.href));

  return (
    <div className="min-h-dvh lg:pl-[17rem]">
      <aside className="fixed inset-y-0 left-0 hidden w-[17rem] flex-col gap-6 bg-side px-3 py-5 text-side-ink lg:flex">
        <Sidebar person={person} />
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <aside className="relative flex h-full w-[18rem] flex-col gap-6 bg-side px-3 py-5 text-side-ink">
            <Sidebar person={person} onNavigate={() => setOpen(false)} onClose={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-line bg-bg/85 px-4 backdrop-blur-md lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            className="grid size-9 place-items-center rounded-xl border border-line bg-surface text-ink lg:hidden"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="size-5" />
          </button>
          <div className="min-w-0 leading-tight">
            <p className="font-display truncate text-lg font-semibold">{section?.label ?? "Wendish"}</p>
            <p className="hidden text-xs text-muted sm:block">{today}</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          {pathname !== "/lots/new" && (
            <Link
              href="/lots/new"
              aria-label="New lot"
              className="inline-flex size-9 items-center justify-center gap-1.5 rounded-full bg-brand text-sm font-medium text-brand-ink shadow-sm transition hover:bg-brand-strong sm:size-auto sm:px-3.5 sm:py-2"
            >
              <Plus className="size-4" aria-hidden="true" /> <span className="hidden sm:inline">New lot</span>
            </Link>
          )}
          <NotificationBell notifications={notifications} />
          <ThemeToggle />
          <span className="hidden items-center gap-2 border-l border-line pl-3 md:flex">
            <Avatar name={person.name} className="size-8 text-sm" />
            <span className="text-sm font-medium">{person.name}</span>
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-6 lg:px-8 lg:py-8">{children}</main>
    </div>
  );
}
