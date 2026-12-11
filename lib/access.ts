import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { featureKeys, type FeatureKey } from "@/config/app";
import { createClient, getSignedInUser } from "@/lib/supabase/server";

export type Role = "owner" | "admin" | "staff";

export type Access = {
  userId: string;
  email: string | null;
  fullName: string | null;
  /** null = signed in, but not on the staff list (or switched off). */
  role: Role | null;
  isOwner: boolean;
  isManager: boolean;
  /** Feature keys this person may use. */
  allowed: FeatureKey[];
};

/**
 * Who is signed in and what they may open. Read once per request.
 * The database enforces the sensitive areas again with its own rules, so this
 * decides what is shown, not what is safe.
 */
export const getAccess = cache(async (): Promise<Access | null> => {
  const user = await getSignedInUser();
  if (!user) return null;

  const supabase = await createClient();
  let row: { full_name: string | null; role: string; permissions?: string[] | null; active?: boolean | null } | null = null;

  const full = await supabase.from("app_users").select("full_name, role, permissions, active").eq("user_id", user.id).maybeSingle();
  if (full.error) {
    // The staff-access database update has not been run yet: fall back to the old columns.
    const basic = await supabase.from("app_users").select("full_name, role").eq("user_id", user.id).maybeSingle();
    row = basic.data;
  } else {
    row = full.data;
  }

  const active = row ? row.active !== false : false;
  const role = row && active ? ((row.role === "clerk" ? "staff" : row.role) as Role) : null;
  const isManager = role === "owner" || role === "admin";
  const allowed = isManager ? featureKeys : featureKeys.filter((key) => role === "staff" && (row?.permissions ?? []).includes(key));

  return { userId: user.id, email: user.email, fullName: row?.full_name ?? null, role, isOwner: role === "owner", isManager, allowed };
});

export function canUse(access: Access | null, feature: FeatureKey | "manager") {
  if (!access?.role) return false;
  return feature === "manager" ? access.isManager : access.allowed.includes(feature);
}

/** For pages, layouts and server actions: sends the person away if the feature is not switched on for them. */
export async function requireFeature(feature: FeatureKey | "manager"): Promise<Access> {
  const access = await getAccess();
  if (!access) redirect("/login");
  if (!canUse(access, feature)) redirect("/no-access");
  return access;
}

/** Deliveries are shared by Goods in (customers) and Purchases (Wendish): either feature opens the work on them. */
export async function requireGoods(): Promise<Access> {
  const access = await getAccess();
  if (!access) redirect("/login");
  if (!canUse(access, "lots") && !canUse(access, "purchases")) redirect("/no-access");
  return access;
}
