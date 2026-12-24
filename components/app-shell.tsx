"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  BanknoteArrowDown,
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  BarChart3,
  Boxes,
  CandlestickChart,
  LifeBuoy,
  FileText,
  Handshake,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeft,
  Plus,
  Receipt,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Truck,
  Users,
  Wallet,
  X,
  type LucideIcon,
  TrendingUp,
  UserRound,
} from "lucide-react";
import { appConfig, navItems, type NavItem } from "@/config/app";
import { NavProgress, RefreshOnReturn } from "@/components/app-feel";
import { BrandGlyph, BrandMark, BrandName, CompanyMark } from "@/components/brand-mark";
import { InstallButton } from "@/components/pwa";
import { NotificationBell } from "@/components/notification-bell";
import { PriceTicker } from "@/components/price-ticker";
import { ThemeToggle } from "@/components/theme-toggle";
import type { TickerItem } from "@/lib/market-catalogue";
import type { Notifications } from "@/lib/notifications";
import { cn } from "@/lib/utils";

const icons: Record<string, LucideIcon> = {
  "/dashboard": LayoutDashboard,
  "/lots": Truck,
  "/purchases": ShoppingCart,
  "/stock": Boxes,
  "/prices": CandlestickChart,
  "/sales": Handshake,
  "/invoices": FileText,
  "/payments": ArrowLeftRight,
  "/payroll": BanknoteArrowDown,
  "/expenses": Receipt,
  "/investors": Wallet,
  "/parties": Users,
  "/reports": BarChart3,
  "/payback": TrendingUp,
  "/team": ShieldCheck,
  "/settings": Settings,
  "/support": LifeBuoy,
};

// Each section keeps its own colour in the menu, so it can be found at a glance.
const iconTint: Record<string, string> = {
  "/dashboard": "text-sky-300",
  "/lots": "text-cyan-300",
  "/purchases": "text-orange-300",
  "/stock": "text-teal-300",
  "/prices": "text-green-300",
  "/sales": "text-emerald-300",
  "/invoices": "text-blue-300",
  "/payments": "text-indigo-300",
  "/payroll": "text-amber-300",
  "/expenses": "text-rose-300",
  "/investors": "text-fuchsia-300",
  "/parties": "text-violet-300",
  "/reports": "text-lime-300",
  "/payback": "text-emerald-300",
  "/team": "text-yellow-300",
  "/settings": "text-slate-300",
  "/support": "text-amber-300",
};

/** Build phases already live. Pages from later phases are marked "Soon" in the menu. */
const LIVE_PHASE = 4;
// The Admin sections (contacts, reports, team, settings, help) are not in this list: they open
// from the "Settings & admin" button at the top of the menu, where nobody has to scroll to find them.
const groups: NavItem["group"][] = ["Operations", "Money", "Investors"];

type Person = { name: string; role: string };

// Bottom tab bar on phones, in order of preference; the first four the person may open are shown.
const tabChoices: { href: string; short: string; feature?: string }[] = [
  { href: "/dashboard", short: "Home" },
  { href: "/lots", short: "Goods in", feature: "lots" },
  { href: "/payments", short: "Payments", feature: "invoices" },
  { href: "/payroll", short: "Wages", feature: "payroll" },
  { href: "/stock", short: "Stock", feature: "stock" },
  { href: "/sales", short: "Sales", feature: "sales" },
  { href: "/purchases", short: "Buying", feature: "purchases" },
  { href: "/parties", short: "Contacts", feature: "contacts" },
];
type Can = { allowed: string[]; isManager: boolean; isPlatformAdmin: boolean };

function visible(item: NavItem, can: Can) {
  if (!item.feature) return true;
  if (item.feature === "platform") return can.isPlatformAdmin;
  return item.feature === "manager" ? can.isManager : can.allowed.includes(item.feature);
}

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function Nav({ can, onNavigate }: { can: Can; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-2.5 pb-1">
      {groups.map((group) => {
        const items = navItems.filter((item) => item.group === group && visible(item, can));
        if (items.length === 0) return null;
        return (
        <div key={group}>
          <p className="side-label px-3 pb-1 text-xs font-medium text-side-muted">{group}</p>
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
                      title={item.label}
                      className={cn(
                        "side-row group relative flex items-center gap-3 rounded-xl border border-transparent px-3 py-1.5 text-sm transition-colors",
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
                      <span className="side-label flex-1 truncate">{item.label}</span>
                      {soon && <span className="side-label rounded-full bg-white/8 px-1.5 py-0.5 text-[10px] font-medium text-side-muted">Soon</span>}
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

/**
 * "Settings & admin", right under the logo. Pressing it opens the sections that
 * used to sit at the very bottom of the menu, below the fold on smaller screens.
 * It opens by itself while one of those sections is on screen.
 */
function SettingsMenu({ can, onNavigate }: { can: Can; onNavigate?: () => void }) {
  const pathname = usePathname();
  const items = [...navItems.filter((item) => item.group === "Admin" && visible(item, can)), { href: "/account", label: "My account and password" }];
  const inside = items.some((item) => isActive(pathname, item.href));
  const [opened, setOpened] = useState(false);
  const open = opened || inside;
  return (
    <div className="side-tile rounded-2xl">
      <button
        type="button"
        onClick={() => setOpened(!open)}
        aria-expanded={open}
        title="Settings & admin"
        className="side-row flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm font-semibold text-white transition hover:bg-white/8"
      >
        <span className="gloss grid size-7 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-highlight via-brand to-leaf text-white shadow-md">
          <Settings className="relative z-10 size-4" aria-hidden="true" />
        </span>
        <span className="side-label flex-1 truncate">Settings & admin</span>
        <ChevronDown className={cn("side-label size-4 shrink-0 text-side-muted transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open && (
        <ul className="flex flex-col gap-0.5 px-1.5 pb-1.5">
          {items.map((item) => {
            const Icon = icons[item.href] ?? UserRound;
            const active = isActive(pathname, item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  title={item.label}
                  className={cn(
                    "side-row flex items-center gap-3 rounded-xl border border-transparent px-2 py-1.5 text-sm transition-colors",
                    active ? "side-active font-medium text-white" : "text-side-ink/85 hover:bg-white/8 hover:text-white",
                  )}
                >
                  <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg bg-white/8", iconTint[item.href] ?? "text-side-ink")}>
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <span className="side-label flex-1 truncate">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/**
 * The menu's scrolling part. On a short screen some sections sit below the fold,
 * so when there is more to see an arrow says so, and pressing it goes there.
 */
function NavScroller({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ up: false, down: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setMore({ up: el.scrollTop > 8, down: el.scrollTop + el.clientHeight < el.scrollHeight - 8 });
    check();
    el.addEventListener("scroll", check, { passive: true });
    const watch = new ResizeObserver(check);
    watch.observe(el);
    if (el.firstElementChild) watch.observe(el.firstElementChild);
    return () => {
      el.removeEventListener("scroll", check);
      watch.disconnect();
    };
  }, []);
  const go = (direction: 1 | -1) => ref.current?.scrollBy({ top: direction * ref.current.clientHeight * 0.75, behavior: "smooth" });
  const arrow = "pointer-events-auto grid h-6 w-11 place-items-center rounded-full border border-white/20 bg-white/15 text-white shadow-lg backdrop-blur transition hover:bg-white/25";
  return (
    <div className="relative -mx-1 min-h-0 flex-1">
      <div ref={ref} className="h-full quiet-scroll overflow-y-auto px-1">
        {children}
      </div>
      {more.up && (
        <div className="pointer-events-none absolute inset-x-0 top-0 flex h-12 items-start justify-center bg-gradient-to-b from-[var(--side)] to-transparent">
          <button type="button" onClick={() => go(-1)} aria-label="Show the sections above" title="More above" className={arrow}>
            <ChevronUp className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
      {more.down && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex h-14 items-end justify-center bg-gradient-to-t from-[var(--side)] to-transparent">
          <button type="button" onClick={() => go(1)} aria-label="Show the sections below" title="More below" className={arrow}>
            <ChevronDown className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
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
    <div className="side-tile side-row flex items-center gap-2 rounded-2xl p-2">
      <Link href="/account" title="My account and password" className="side-row flex min-w-0 flex-1 items-center gap-3 rounded-xl p-0.5 transition hover:bg-white/8">
        <Avatar name={person.name} />
        <span className="side-label min-w-0 flex-1 leading-tight">
          <span className="block truncate text-sm font-semibold text-white">{person.name}</span>
          <span className="block text-xs text-side-muted">{person.role}</span>
        </span>
      </Link>
      <form action="/auth/signout" method="post" className="side-label">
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

function Sidebar({ person, company, logo, can, onNavigate, onClose }: { person: Person; company: string | null; logo: string | null; can: Can; onNavigate?: () => void; onClose?: () => void }) {
  return (
    <>
      <div className="side-row flex items-center justify-between gap-2 px-2">
        <Link href="/dashboard" onClick={onNavigate} className="min-w-0 rounded-xl">
          <BrandName company={company} logo={logo} />
        </Link>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Close menu" className="grid size-9 place-items-center rounded-xl text-white hover:bg-white/10">
            <X className="size-5" />
          </button>
        )}
      </div>
      <SettingsMenu can={can} onNavigate={onNavigate} />
      <NavScroller>
        <Nav can={can} onNavigate={onNavigate} />
      </NavScroller>
      <InstallButton after={onNavigate} className="side-tile flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm font-medium text-white lg:hidden">
        <Smartphone className="size-5 text-leaf-soft" aria-hidden="true" /> Install app on this phone
      </InstallButton>
      {/* Only the people who run Mineralserv see this: it leaves the company's shed for the admin area. */}
      {can.isPlatformAdmin && (
        <Link
          href="/admin"
          onClick={onNavigate}
          title={`${appConfig.name} admin`}
          className="side-row flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 text-sm font-medium text-white transition hover:bg-white/12"
        >
          <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-white">
            <svg viewBox="0 0 127 146" aria-hidden="true" className="size-4">
              <BrandGlyph />
            </svg>
          </span>
          <span className="side-label flex-1 truncate">{appConfig.name} admin</span>
        </Link>
      )}
      <PersonCard person={person} />
    </>
  );
}

export function AppShell({
  person,
  company,
  logo = null,
  allowed,
  isManager,
  isPlatformAdmin = false,
  today,
  notifications,
  ticker,
  children,
}: {
  person: Person;
  /** The business whose records these are, shown under the logo. */
  company: string | null;
  /** That business's own logo, if it has uploaded one. */
  logo?: string | null;
  /** Feature keys this person may open; the menu shows only these. */
  allowed: string[];
  isManager: boolean;
  /** Shows the Companies page, for the people who run the platform. */
  isPlatformAdmin?: boolean;
  today: string;
  /** Still loading when the page first shows. */
  notifications: Promise<Notifications>;
  /** Mineral prices for the moving strip at the bottom. Still loading when the page first shows. */
  ticker: Promise<TickerItem[]>;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const section = navItems.find((item) => isActive(pathname, item.href));
  const can: Can = { allowed, isManager, isPlatformAdmin };
  const titles: Record<string, string> = { "/account": "My account" };
  const router = useRouter();
  // The choice is kept on this device and applied before the page paints (see the script in app/layout.tsx),
  // so the menu does not jump on every load. It is a class on <html>, which the styles in globals.css follow.
  const toggleMenu = () => {
    const narrow = document.documentElement.classList.toggle("side-rail");
    try {
      if (narrow) window.localStorage.setItem("side-menu", "narrow");
      else window.localStorage.removeItem("side-menu");
    } catch {
      // Storage refused (private browsing): the choice lasts until the page is reloaded.
    }
  };
  // Inner pages (/lots/123, /invoices/new) are one or more levels below a section.
  const nested = pathname.split("/").filter(Boolean).length > 1;
  const goBack = () => {
    if (window.history.length > 1) router.back();
    else router.push(`/${pathname.split("/")[1]}`);
  };
  // Up to four sections this person uses most, then "More" for the full menu.
  const tabs = tabChoices.filter((t) => !t.feature || allowed.includes(t.feature)).slice(0, 4);

  return (
    <div className="min-h-dvh transition-[padding] duration-200 lg:pl-[var(--side-w)]">
      <Suspense>
        <NavProgress />
      </Suspense>
      <RefreshOnReturn />
      <aside className="side-desktop side-glass fixed inset-y-0 left-0 hidden w-[var(--side-w)] flex-col gap-4 overflow-hidden px-3 py-4 text-side-ink transition-[width] duration-200 lg:flex">
        <Sidebar person={person} company={company} logo={logo} can={can} />
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-[#061224]/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="side-glass safe-bottom relative flex h-full w-[18rem] flex-col gap-4 quiet-scroll overflow-y-auto px-3 py-5 text-side-ink">
            <Sidebar person={person} company={company} logo={logo} can={can} onNavigate={() => setOpen(false)} onClose={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <header className="glass-bar safe-x sticky top-0 z-30 flex h-16 items-center justify-between gap-3 lg:px-8">
        <div className="flex min-w-0 items-center gap-2">
          {/* Larger screens: fold the menu down to its icons, so the page gets the width. */}
          <button
            type="button"
            onClick={toggleMenu}
            aria-label="Make the menu narrow or wide"
            title="Narrow or widen the menu"
            className="-ml-2 hidden size-9 place-items-center rounded-xl text-muted transition hover:bg-brand/10 hover:text-brand lg:grid"
          >
            <PanelLeft className="size-5" aria-hidden="true" />
          </button>
          {/* An installed phone app has no browser back button, so inner pages get their own. */}
          {nested ? (
            <button type="button" onClick={goBack} aria-label="Back" className="-ml-1.5 grid size-10 place-items-center rounded-full text-brand active:bg-brand/10 lg:hidden">
              <ChevronLeft className="size-7" strokeWidth={2.25} />
            </button>
          ) : (
            <span className="lg:hidden">
              {company ? <CompanyMark name={company} logo={logo} className="size-9 rounded-[0.6rem] text-sm" /> : <BrandMark className="size-9" />}
            </span>
          )}
          <div className="min-w-0 leading-tight">
            <p className="font-display truncate text-lg font-semibold">{section?.label.replace(/ \(.*\)$/, "") ?? titles[pathname] ?? company ?? appConfig.name}</p>
            <p className="hidden text-xs text-muted sm:block">{today}</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          {pathname !== "/lots/new" && allowed.includes("lots") && (
            <Link
              href="/lots/new"
              aria-label="Receive goods"
              className="gloss inline-flex size-9 items-center justify-center gap-1.5 rounded-full bg-gradient-to-b from-highlight to-brand text-sm font-medium text-brand-ink shadow-lg shadow-brand/30 transition hover:brightness-110 sm:size-auto sm:px-3.5 sm:py-2"
            >
              <Plus className="size-4" aria-hidden="true" /> <span className="hidden sm:inline">Receive goods</span>
            </Link>
          )}
          <Suspense
            fallback={
              <span aria-hidden="true" className="grid size-9 place-items-center rounded-full border border-line bg-surface text-muted">
                <Bell className="size-[18px]" />
              </span>
            }
          >
            <NotificationBell promise={notifications} />
          </Suspense>
          <ThemeToggle />
          <span className="hidden items-center gap-2 border-l border-line pl-3 md:flex">
            <Avatar name={person.name} className="size-8 text-sm" />
            <span className="text-sm font-medium">{person.name}</span>
          </span>
        </div>
      </header>

      <main className="above-tabs safe-x mx-auto w-full max-w-6xl pt-6 lg:px-8 lg:pt-8">{children}</main>

      {/* Larger screens: prices move along the bottom edge. On phones the strip rides on top of the tab bar below. */}
      <div className="fixed bottom-0 left-[var(--side-w)] right-0 z-20 hidden transition-[left] duration-200 lg:block">
        <Suspense>
          <PriceTicker promise={ticker} />
        </Suspense>
      </div>

      {/* Phone: the main sections sit under the thumb, as in any phone app. */}
      <nav aria-label="Quick menu" className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 shadow-[0_-8px_24px_-12px_rgb(11_37_69/0.25)] backdrop-blur-xl lg:hidden">
        <Suspense>
          <PriceTicker promise={ticker} className="border-b border-t-0" />
        </Suspense>
        <ul className="mx-auto flex max-w-md items-stretch justify-around px-2">
          {tabs.map((tab) => {
            const Icon = icons[tab.href] ?? LayoutDashboard;
            const active = isActive(pathname, tab.href);
            return (
              <li key={tab.href} className="flex-1">
                <Link href={tab.href} aria-current={active ? "page" : undefined} className={cn("flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium transition active:scale-95", active ? "text-brand" : "text-muted")}>
                  <span className={cn("grid h-7 w-12 place-items-center rounded-full transition", active && "bg-brand/12")}>
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  {tab.short}
                </Link>
              </li>
            );
          })}
          <li className="flex-1">
            <button type="button" onClick={() => setOpen(true)} aria-label="Open the full menu" className="flex w-full flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-muted transition active:scale-95">
              <span className="grid h-7 w-12 place-items-center">
                <Menu className="size-5" aria-hidden="true" />
              </span>
              More
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}
