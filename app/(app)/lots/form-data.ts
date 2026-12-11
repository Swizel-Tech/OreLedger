import "server-only";
import { createClient } from "@/lib/supabase/server";

type Option = { id: string; name: string };

/** Pick-lists and defaults the goods form needs. */
export async function loadLotFormData() {
  const supabase = await createClient();
  const [customers, suppliers, minerals, settings] = await Promise.all([
    supabase.from("parties").select("id, name").contains("roles", ["customer"]).eq("is_active", true).order("name"),
    supabase.from("parties").select("id, name").contains("roles", ["supplier"]).eq("is_active", true).order("name"),
    supabase.from("minerals").select("id, name, can_be_input, is_waste").eq("is_active", true).order("name"),
    supabase.from("settings").select("default_separation_rate_per_tonne").maybeSingle(),
  ]);
  const all = (minerals.data ?? []) as (Option & { can_be_input: boolean; is_waste: boolean })[];
  const pick = (rows: typeof all) => rows.map(({ id, name }) => ({ id, name }));
  return {
    customers: (customers.data ?? []) as Option[],
    suppliers: (suppliers.data ?? []) as Option[],
    /** What a customer's truck can carry: ore that goes for separation. */
    minerals: pick(all.filter((m) => m.can_be_input)),
    /** What Wendish can buy: ore, or a finished mineral to resell. */
    buyable: pick(all.filter((m) => !m.is_waste)),
    defaultRate: Number(settings.data?.default_separation_rate_per_tonne ?? 0),
  };
}
