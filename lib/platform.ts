/** One company as the Mineralserv admin area sees it: who to contact and how much the app is used. Never amounts. */
export type CompanyRow = {
  id: string;
  name: string;
  slug: string;
  status: "pending" | "active" | "suspended" | "rejected";
  status_reason: string | null;
  created_at: string;
  decided_at: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  shed_address: string | null;
  notes: string | null;
  owner_name: string | null;
  owner_email: string | null;
  people: number;
  people_active: number;
  last_activity: string | null;
  changes_30d: number;
  changes_7d: number;
  deliveries: number;
  invoices: number;
  payments: number;
  contacts: number;
  sales: number;
  has_logo: boolean;
  unread: number;
  last_message: string | null;
};

export const statusLabels: Record<CompanyRow["status"], { text: string; tone: "warn" | "ok" | "danger" | "neutral" }> = {
  pending: { text: "Waiting for approval", tone: "warn" },
  active: { text: "Active", tone: "ok" },
  suspended: { text: "Switched off", tone: "danger" },
  rejected: { text: "Rejected", tone: "neutral" },
};

/** "today", "3 days ago", "never": how long since something happened. */
export function ago(iso: string | null) {
  if (!iso) return "never";
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  return months === 1 ? "a month ago" : `${months} months ago`;
}

/** "0803 123 4567" -> "2348031234567", for a WhatsApp link. */
export function whatsappNumber(phone: string | null) {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length < 10) return null;
  return digits.startsWith("0") ? `234${digits.slice(1)}` : digits;
}

/** Approved, but nothing recorded for two weeks: worth a call. */
export function isQuiet(c: Pick<CompanyRow, "last_activity">) {
  return !c.last_activity || Date.now() - new Date(c.last_activity).getTime() > 14 * 86_400_000;
}
