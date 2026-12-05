"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  BanknoteArrowDown,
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
  ShieldCheck,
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
  "/payroll": BanknoteArrowDown,
  "/expenses": Receipt,
  "/investors": Wallet,
  "/parties": Users,
  "/reports": BarChart3,
  "/team": ShieldCheck,
  "/settings": Settings,
};

// Each section keeps its own colour in the menu, so it can be found at a glance.
const iconTint: Record<string, string> = {
  "/dashboard": "text-sky-300",
  "/lots": "text-cyan-300",
  "/purchases": "text-orange-300",
  "/stock": "text-teal-300",
  "/sales": "text-emerald-300",
  "/invoices": "text-blue-300",
  "/payments": "text-indigo-300",
  "/payroll": "text-amber-300",
  "/expenses": "text-rose-300",
  "/investors": "text-fuchsia-300",
  "/parties": "text-violet-300",
  "/reports": "text-lime-300",
  "/team": "text-yellow-300",
  "/settings": "text-slate-300",
};

/** Build phases already live. Pages from later phases are marked "Soon" in the menu. */
const LIVE_PHASE = 2;
const groups: NavItem["group"][] = ["Operations", "Money", "Investors", "Admin"];

type Person = { name: string; role: string };
type Can = { allowed: string[]; isManager: boolean };

function visible(item: NavItem, can: Can) {
  if (!item.feature) return true;
  return item.feature === "manager" ? can.isManager : can.allowed.includes(item.feature);
}

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function Nav({ can, onNavigate }: { can: Can; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-3.5">
      {groups.map((group) => {
        const items = navItems.filter((item) => item.group === group && visible(item, can));
        if (items.length === 0) return null;
        return (
        <div key={group}>
          <p className="px-3 pb-1 text-xs font-medium text-side-muted">{group}</p>
          <ul className="flex flex-col gap-0.5">
            {items.map((item) => {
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
                        "group relative flex items-center gap-3 rounded-xl border border-transparent px-3 py-1.5 text-sm transition-colors",
                        active ? "side-active font-medium text-white" : "text-side-ink/85 hover:bg-white/8 hover:text-white",
                      )}
                    >
                      <span
                        className={cn(
                          "grid size-7 shrink-0 place-items-center rounded-lg transition-colors",
                          active ? "gloss bg-gradient-to-br from-highlight via-brand to-leaf text-white shadow-md shadow-sky-500/40" : cn("bg-white/8", iconTint[item.href] ?? "text-side-ink"),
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
        );
      })}
    </nav>
  );
}

function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("gloss font-display grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-highlight to-leaf text-base font-semibold text-white shadow-md shadow-sky-500/30", className)}
    >
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

function PersonCard({ person }: { person: Person }) {
  return (
    <div className="side-tile flex items-center gap-2 rounded-2xl p-2">
      <Link href="/account" title="My account and password" className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-0.5 transition hover:bg-white/8">
        <Avatar name={person.name} />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-sm font-semibold text-white">{person.name}</span>
          <span className="block text-xs text-side-muted">{person.role}</span>
        </span>
      </Link>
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

function Sidebar({ person, can, onNavigate, onClose }: { person: Person; can: Can; onNavigate?: () => void; onClose?: () => void }) {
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
        <Nav can={can} onNavigate={onNavigate} />
      </div>
      <PersonCard person={person} />
    </>
  );
}

export function AppShell({
  person,
  allowed,
  isManager,
  today,
  notifications,
  children,
}: {
  person: Person;
  /** Feature keys this person may open; the menu shows only these. */
  allowed: string[];
  isManager: boolean;
  today: string;
  notifications: Notifications;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const section = navItems.find((item) => isActive(pathname, item.href));
  const can: Can = { allowed, isManager };
  const titles: Record<string, string> = { "/account": "My account", "/no-access": "Wendish" };

  return (
    <div className="min-h-dvh lg:pl-[17rem]">
      <aside className="side-glass fixed inset-y-0 left-0 hidden w-[17rem] flex-col gap-4 px-3 py-4 text-side-ink lg:flex">
        <Sidebar person={person} can={can} />
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-[#061224]/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="side-glass relative flex h-full w-[18rem] flex-col gap-6 px-3 py-5 text-side-ink">
            <Sidebar person={person} can={can} onNavigate={() => setOpen(false)} onClose={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <header className="glass-bar sticky top-0 z-30 flex h-16 items-center justify-between gap-3 px-4 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            className="glass grid size-9 place-items-center rounded-xl text-ink lg:hidden"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="size-5" />
          </button>
          <div className="min-w-0 leading-tight">
            <p className="font-display truncate text-lg font-semibold">{section?.label ?? titles[pathname] ?? "Wendish"}</p>
            <p className="hidden text-xs text-muted sm:block">{today}</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          {pathname !== "/lots/new" && allowed.includes("lots") && (
            <Link
              href="/lots/new"
              aria-label="New lot"
              className="gloss inline-flex size-9 items-center justify-center gap-1.5 rounded-full bg-gradient-to-b from-highlight to-brand text-sm font-medium text-brand-ink shadow-lg shadow-brand/30 transition hover:brightness-110 sm:size-auto sm:px-3.5 sm:py-2"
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
