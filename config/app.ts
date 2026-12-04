/**
 * App identity — the one place to change the name, owner label and branding.
 *
 * The ED's company is Wendish Global Limited. The codebase / repo is still
 * called OreLedger. Changing `name` here renames the app everywhere
 * (browser tab, sidebar, login page).
 * Invoice headers (business name, RC number, bank details) are NOT set here:
 * they live in the database `settings` table and are edited on the Settings page.
 */
export const appConfig = {
  name: "Wendish Global Ltd",
  tagline: "Tin Shed ERP",
  ownerLabel: "ED",
  currency: "NGN",
  locale: "en-NG",
  timeZone: "Africa/Lagos",
} as const;

export type NavItem = {
  href: string;
  label: string;
  phase: number;
  group: "Operations" | "Money" | "Investors" | "Admin";
};

/** Sidebar menu. `phase` is the build phase in docs/PLAN.md that delivers the page. */
export const navItems: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", phase: 4, group: "Operations" },
  { href: "/lots", label: "Lots", phase: 1, group: "Operations" },
  { href: "/purchases", label: "Ore purchases", phase: 2, group: "Operations" },
  { href: "/stock", label: "Stock", phase: 1, group: "Operations" },
  { href: "/sales", label: "Sales", phase: 2, group: "Money" },
  { href: "/invoices", label: "Invoices", phase: 2, group: "Money" },
  { href: "/payments", label: "Payments", phase: 2, group: "Money" },
  { href: "/expenses", label: "Expenses", phase: 4, group: "Money" },
  { href: "/investors", label: "Investors", phase: 3, group: "Investors" },
  { href: "/parties", label: "Customers & contacts", phase: 1, group: "Admin" },
  { href: "/reports", label: "Reports", phase: 4, group: "Admin" },
  { href: "/settings", label: "Settings", phase: 0, group: "Admin" },
];
