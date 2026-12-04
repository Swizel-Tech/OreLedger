import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { statusLabels, type LotStatus } from "@/lib/types";
import { formatDate, formatPct, todayISO } from "@/lib/utils";

export type Notice = {
  id: string;
  tone: "danger" | "warn" | "info" | "ok";
  title: string;
  detail: string;
  href: string;
  /** When it happened (activity only), as an ISO timestamp. */
  at?: string;
};

export type Notifications = { attention: Notice[]; activity: Notice[] };

type OpenLot = { id: string; lot_no: string; status: LotStatus; settlement: string | null; arrival_date: string };
type Flag = { lot_id: string; lot_no: string; variance_pct: number };
type Audit = { at: string; action: string; row_id: string; old_data: Record<string, unknown> | null; new_data: Record<string, unknown> | null };

/**
 * What needs the owner's attention right now, and what has happened lately.
 * Nothing is stored: the list is worked out from the lots themselves, so it
 * can never go stale or disagree with the records.
 */
export async function loadNotifications(supabase: SupabaseClient): Promise<Notifications> {
  const today = todayISO();
  const [open, flags, audit] = await Promise.all([
    supabase
      .from("lots")
      .select("id, lot_no, status, settlement, arrival_date")
      .in("status", ["received", "processing", "separated"])
      .order("arrival_date")
      .limit(100),
    supabase.from("lot_weight_check").select("lot_id, lot_no, variance_pct").eq("flagged", true).limit(20),
    supabase
      .from("audit_log")
      .select("at, action, row_id, old_data, new_data")
      .eq("table_name", "lots")
      .order("at", { ascending: false })
      .limit(15),
  ]);

  const attention: Notice[] = [];

  for (const f of (flags.data ?? []) as Flag[]) {
    attention.push({
      id: `flag-${f.lot_id}`,
      tone: "danger",
      title: `${f.lot_no}: the weights do not add up`,
      detail: `${formatPct(Math.abs(Number(f.variance_pct)))} of the load is unaccounted for.`,
      href: `/lots/${f.lot_id}`,
    });
  }

  for (const l of (open.data ?? []) as OpenLot[]) {
    if (l.status === "separated") {
      attention.push({
        id: `settle-${l.id}`,
        tone: "info",
        title: `${l.lot_no} is ready to settle`,
        detail: l.settlement ? "Separation is done. Mark it settled once paid." : "Separation is done, but how it settles is not chosen yet.",
        href: `/lots/${l.id}`,
      });
    } else if (!l.settlement) {
      attention.push({
        id: `decide-${l.id}`,
        tone: "warn",
        title: `${l.lot_no}: settlement not decided`,
        detail: "Choose whether the customer pays the fee or Wendish buys.",
        href: `/lots/${l.id}/edit`,
      });
    }
    if (l.status === "received" && l.arrival_date < today && l.settlement !== "raw_buyout") {
      attention.push({
        id: `waiting-${l.id}`,
        tone: "warn",
        title: `${l.lot_no} has not started separation`,
        detail: `It arrived on ${formatDate(l.arrival_date)}.`,
        href: `/lots/${l.id}`,
      });
    }
  }

  const activity: Notice[] = [];
  for (const r of (audit.data ?? []) as Audit[]) {
    const lotNo = String(r.new_data?.lot_no ?? r.old_data?.lot_no ?? "A lot");
    if (r.action === "insert") {
      activity.push({ id: `a-${r.at}`, tone: "info", title: `${lotNo} weighed in`, detail: "", href: `/lots/${r.row_id}`, at: r.at });
    } else if (r.old_data?.status !== r.new_data?.status && typeof r.new_data?.status === "string") {
      const status = r.new_data.status as LotStatus;
      activity.push({
        id: `a-${r.at}`,
        tone: status === "void" ? "danger" : status === "settled" || status === "closed" ? "ok" : "info",
        title: status === "void" ? `${lotNo} voided` : `${lotNo} moved to ${statusLabels[status] ?? status}`,
        detail: "",
        href: `/lots/${r.row_id}`,
        at: r.at,
      });
    }
  }

  return { attention, activity: activity.slice(0, 8) };
}
