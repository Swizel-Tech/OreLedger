import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { featureKeys, type FeatureKey } from "@/config/app";
import { createClient, getSignedInUser } from "@/lib/supabase/server";

export type Role = "owner" | "admin" | "staff";

export type CompanyStatus = "pending" | "active" | "suspended" | "rejected";

export type Access = {
  userId: string;
  /** The company this sign-in belongs to. Null only before the companies database update has been run. */
  companyId: string | null;
  /** That company's name and standing. A company that is not "active" sees a waiting or switched-off screen. */
  company: { name: string; status: CompanyStatus; reason: string | null } | null;
  /** Runs the platform itself: approves companies and brings in world prices. */
  isPlatformAdmin: boolean;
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
  let row: { full_name: string | null; role: string; permissions?: string[] | null; active?: boolean | null; company_id?: string | null } | null = null;

  const withCompany = await supabase.from("app_users").select("full_name, role, permissions, active, company_id").eq("user_id", user.id).maybeSingle();
  if (!withCompany.error) {
    row = withCompany.data;
  } else {
    // The companies database update has not been run yet: everyone is the one business.
    const full = await supabase.from("app_users").select("full_name, role, permissions, active").eq("user_id", user.id).maybeSingle();
    if (full.error) {
      // Nor the staff-access one: fall back to the oldest columns.
      const basic = await supabase.from("app_users").select("full_name, role").eq("user_id", user.id).maybeSingle();
      row = basic.data;
    } else {
      row = full.data;
    }
  }

  let company: Access["company"] = null;
  let isPlatformAdmin = false;
  if (row?.company_id) {
    const [found, platform] = await Promise.all([
      supabase.from("companies").select("name, status, status_reason").eq("id", row.company_id).maybeSingle(),
      supabase.rpc("is_platform_admin"),
    ]);
    if (found.data) company = { name: found.data.name as string, status: found.data.status as CompanyStatus, reason: (found.data.status_reason as string | null) ?? null };
    isPlatformAdmin = platform.data === true;
  }

  // A person is "in" when they are switched on and their company is approved.
  const active = row ? row.active !== false && (!company || company.status === "active") : false;
  const role = row && active ? ((row.role === "clerk" ? "staff" : row.role) as Role) : null;
  const isManager = role === "owner" || role === "admin";
  const allowed = isManager ? featureKeys : featureKeys.filter((key) => role === "staff" && (row?.permissions ?? []).includes(key));

  return {
    userId: user.id,
    companyId: row?.company_id ?? null,
    company,
    isPlatformAdmin: isPlatformAdmin && role !== null,
    email: user.email,
    fullName: row?.full_name ?? null,
    role,
    isOwner: role === "owner",
    isManager,
    allowed,
  };
});

export function canUse(access: Access | null, feature: FeatureKey | "manager" | "platform") {
  if (!access?.role) return false;
  if (feature === "platform") return access.isPlatformAdmin;
  return feature === "manager" ? access.isManager : access.allowed.includes(feature);
}

/** For pages, layouts and server actions: sends the person away if the feature is not switched on for them. */
export async function requireFeature(feature: FeatureKey | "manager" | "platform"): Promise<Access> {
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
