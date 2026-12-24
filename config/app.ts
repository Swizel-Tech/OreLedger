/**
 * App identity — the one place to change the name, owner label and branding.
 *
 * The product is Mineralserv, made by Wendish Global Limited. The codebase /
 * repo is still called OreLedger. Changing `name` here renames the app
 * everywhere (browser tab, sidebar, login page); the logo is in components/brand-mark.tsx.
 * A business's own name (on invoices, and under the logo in the menu) is NOT set here:
 * it lives in the database `settings` table and is edited on the Settings page.
 */
export const appConfig = {
  name: "Mineralserv",
  tagline: "Mineral shed ERP",
  /** The line on the sign-in page and in link previews. */
  promise: "Every mineral, every kilo, every naira accounted for.",
  /** Shown as "Powered by" on the sign-in page. */
  maker: "Wendish Global Limited",
  ownerLabel: "ED",
  currency: "NGN",
  locale: "en-NG",
  timeZone: "Africa/Lagos",
} as const;

/**
 * Features a staff account can be given. The owner and admins have all of them.
 * The keys are stored in the database (app_users.permissions), so do not rename them.
 */
export const features = [
  { key: "lots", label: "Goods in (customers)", hint: "Customers' trucks: weigh in, record separation and settle." },
  { key: "purchases", label: "Purchases (Wendish)", hint: "Ore and minerals Wendish buys for its own stock." },
  { key: "stock", label: "Stock", hint: "Wendish stock and customers' goods held in the shed." },
  { key: "sales", label: "Sales", hint: "Sell stock to buyers." },
  { key: "invoices", label: "Invoices & payments", hint: "Invoices, payments in and out, receipts." },
  { key: "payroll", label: "Salaries & wages", hint: "Permanent staff salaries and the daily labour register." },
  { key: "expenses", label: "Expenses", hint: "Running costs of the shed." },
  { key: "investors", label: "Investors", hint: "Investments and dividends. Keep this off for most staff." },
  { key: "contacts", label: "Customers & contacts", hint: "Customers, suppliers, buyers and investors." },
  { key: "reports", label: "Reports", hint: "Totals and profit reports." },
  { key: "settings", label: "Settings", hint: "Business details, rates and alerts." },
] as const;

export type FeatureKey = (typeof features)[number]["key"];
export const featureKeys = features.map((f) => f.key) as FeatureKey[];

export type NavItem = {
  href: string;
  label: string;
  phase: number;
  group: "Operations" | "Money" | "Investors" | "Admin";
  /** Feature needed to see the page. "manager" = owner and admins only. "platform" = people who run Mineralserv itself. None = everyone. */
  feature?: FeatureKey | "manager" | "platform";
};

/** Sidebar menu. `phase` is the build phase in docs/PLAN.md that delivers the page. */
export const navItems: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", phase: 4, group: "Operations" },
  { href: "/lots", label: "Goods in (customers)", phase: 1, group: "Operations", feature: "lots" },
  { href: "/purchases", label: "Purchases (Wendish)", phase: 2, group: "Operations", feature: "purchases" },
  { href: "/stock", label: "Stock", phase: 1, group: "Operations", feature: "stock" },
  { href: "/prices", label: "Mineral prices", phase: 4, group: "Operations" },
  { href: "/sales", label: "Sales", phase: 2, group: "Money", feature: "sales" },
  { href: "/invoices", label: "Invoices", phase: 2, group: "Money", feature: "invoices" },
  { href: "/payments", label: "Payments", phase: 2, group: "Money", feature: "invoices" },
  { href: "/payroll", label: "Salaries & wages", phase: 2, group: "Money", feature: "payroll" },
  { href: "/expenses", label: "Expenses", phase: 4, group: "Money", feature: "expenses" },
  { href: "/investors", label: "Investors", phase: 3, group: "Investors", feature: "investors" },
  { href: "/parties", label: "Customers & contacts", phase: 1, group: "Admin", feature: "contacts" },
  { href: "/payback", label: "Payback", phase: 4, group: "Money", feature: "reports" },
  { href: "/reports", label: "Reports", phase: 4, group: "Admin", feature: "reports" },
  { href: "/team", label: "Team & access", phase: 2, group: "Admin", feature: "manager" },
  { href: "/settings", label: "Settings", phase: 0, group: "Admin", feature: "settings" },
  { href: "/support", label: "Help & support", phase: 4, group: "Admin", feature: "manager" },
];
