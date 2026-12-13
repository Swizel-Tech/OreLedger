import "server-only";
import { loadContacts } from "@/lib/contacts";
import { createClient } from "@/lib/supabase/server";

type Option = { id: string; name: string };

/** Pick-lists and defaults the goods form needs. */
export async function loadLotFormData() {
  const supabase = await createClient();
  const [contacts, minerals, settings] = await Promise.all([
    loadContacts(supabase),
    supabase.from("minerals").select("id, name, can_be_input, is_waste").eq("is_active", true).order("name"),
    supabase.from("settings").select("default_separation_rate_per_tonne").maybeSingle(),
  ]);
  const all = (minerals.data ?? []) as (Option & { can_be_input: boolean; is_waste: boolean })[];
  const pick = (rows: typeof all) => rows.map(({ id, name }) => ({ id, name }));
  return {
    /** Everyone in Customers & contacts; the form puts the right role first. */
    contacts,
    /** What a customer's truck can carry: ore that goes for separation. */
    minerals: pick(all.filter((m) => m.can_be_input)),
    /** What Wendish can buy: ore, or a finished mineral to resell. */
    buyable: pick(all.filter((m) => !m.is_waste)),
    defaultRate: Number(settings.data?.default_separation_rate_per_tonne ?? 0),
  };
}
