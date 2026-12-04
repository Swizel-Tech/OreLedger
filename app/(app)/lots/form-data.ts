import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Pick-lists and defaults the lot form needs. */
export async function loadLotFormData() {
  const supabase = await createClient();
  const [customers, minerals, settings] = await Promise.all([
    supabase.from("parties").select("id, name").contains("roles", ["customer"]).eq("is_active", true).order("name"),
    supabase.from("minerals").select("id, name").eq("can_be_input", true).eq("is_active", true).order("name"),
    supabase.from("settings").select("default_separation_rate_per_tonne").maybeSingle(),
  ]);
  return {
    customers: (customers.data ?? []) as { id: string; name: string }[],
    minerals: (minerals.data ?? []) as { id: string; name: string }[],
    defaultRate: Number(settings.data?.default_separation_rate_per_tonne ?? 0),
  };
}
