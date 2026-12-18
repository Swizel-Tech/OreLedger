import "server-only";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { nameRule } from "@/lib/validation";

type Supabase = Awaited<ReturnType<typeof createClient>>;
type Role = "customer" | "supplier" | "buyer" | "investor" | "staff" | "other";

export type ContactResult = { id: string | null } | { error: string; field: string };

/** Every active contact, for the contact boxes on forms. */
export async function loadContacts(supabase: Supabase) {
  const { data } = await supabase.from("parties").select("id, name, roles, phone").eq("is_active", true).order("name");
  return (data ?? []) as { id: string; name: string; roles: string[]; phone: string | null }[];
}

/**
 * Reads a contact box (see ContactPicker) and returns the contact's id.
 * A chosen contact gets the role if it does not have it yet. A new name is matched
 * against existing contacts first, so the same person is not added twice; otherwise it
 * is added to Customers & contacts with the role and any phone number given.
 * Call this only after the rest of the form has passed its checks, so a failed save
 * does not leave a stray contact behind.
 */
export async function resolveContact(
  supabase: Supabase,
  formData: FormData,
  field: string,
  role: Role,
  { required, missing, tagExisting = true }: { required: boolean; missing: string; tagExisting?: boolean },
): Promise<ContactResult> {
  const id = String(formData.get(field) ?? "").trim();
  const newName = String(formData.get(`${field}_new`) ?? "").trim();
  const phoneRaw = String(formData.get(`${field}_phone`) ?? "").trim();
  const phone2Raw = String(formData.get(`${field}_phone2`) ?? "").trim();
  const address = String(formData.get(`${field}_address`) ?? "").trim().slice(0, 300) || null;

  if (id) {
    if (!z.uuid().safeParse(id).success) return { error: missing, field };
    const { data: party } = await supabase.from("parties").select("roles").eq("id", id).maybeSingle();
    if (!party) return { error: "That contact could not be found. Pick again or type the name.", field };
    const roles = (party.roles ?? []) as string[];
    if (tagExisting && !roles.includes(role)) await supabase.from("parties").update({ roles: [...roles, role] }).eq("id", id);
    return { id };
  }

  if (!newName) return required ? { error: missing, field } : { id: null };

  const named = nameRule("Name").safeParse(newName);
  if (!named.success) return { error: named.error.issues[0]?.message ?? "Check the name", field };
  const phone = phoneRaw && /^\+?[0-9][0-9 ()\-]{6,19}$/.test(phoneRaw) ? phoneRaw : null;
  if (phoneRaw && !phone) return { error: "Enter a valid phone number for the new contact", field };
  const validPhone2 = phone2Raw && /^\+?[0-9][0-9 ()\-]{6,19}$/.test(phone2Raw) ? phone2Raw : null;
  if (phone2Raw && !validPhone2) return { error: "Enter a valid other phone number for the new contact", field };
  // With only the second box filled, that number is the main one.
  const mainPhone = phone ?? validPhone2;
  const otherPhone = phone && validPhone2 && validPhone2 !== phone ? validPhone2 : null;

  // The same name typed again is the same person.
  const { data: existing } = await supabase
    .from("parties")
    .select("id, roles, phone, address, is_active")
    .ilike("name", named.data.replace(/[%_\\]/g, "\\$&"))
    .limit(1)
    .maybeSingle();
  if (existing) {
    const roles = (existing.roles ?? []) as string[];
    const patch: { roles?: string[]; phone?: string; address?: string; is_active?: boolean } = {};
    if (existing.is_active === false) patch.is_active = true;
    if (!roles.includes(role)) patch.roles = [...roles, role];
    if (mainPhone && !existing.phone) patch.phone = mainPhone;
    if (address && !existing.address) patch.address = address;
    if (Object.keys(patch).length) await supabase.from("parties").update(patch).eq("id", existing.id);
    return { id: existing.id };
  }

  const row: Record<string, unknown> = { name: named.data, roles: [role], phone: mainPhone, address };
  let created = await supabase.from("parties").insert(otherPhone ? { ...row, other_phones: [otherPhone] } : row).select("id").single();
  if (created.error && otherPhone && /other_phones/.test(created.error.message)) {
    // The extra-phones database update has not been run yet: keep the second number in the notes.
    created = await supabase.from("parties").insert({ ...row, notes: `Other phone: ${otherPhone}` }).select("id").single();
  }
  if (created.error) return { error: `The new contact could not be saved: ${created.error.message}`, field };
  return { id: created.data.id };
}

/** Every record that points at a contact, so they can't be deleted out from under it. */
export async function contactUses(id: string) {
  const supabase = await createClient();
  const count = async (table: string, column: string) => {
    const { count: n } = await supabase.from(table).select("id", { count: "exact", head: true }).eq(column, id);
    return n ?? 0;
  };
  const [goods, bought, sales, invoices, payments, investments, oldPurchases] = await Promise.all([
    count("lots", "customer_id"),
    count("lots", "supplier_id"),
    count("sales", "buyer_id"),
    count("invoices", "party_id"),
    count("payments", "party_id"),
    count("investments", "investor_id"),
    count("ore_purchases", "supplier_id"),
  ]);
  const parts: string[] = [];
  const add = (n: number, one: string, many: string) => n && parts.push(`${n} ${n === 1 ? one : many}`);
  add(goods, "delivery", "deliveries");
  add(bought + oldPurchases, "purchase", "purchases");
  add(sales, "sale", "sales");
  add(invoices, "invoice", "invoices");
  add(payments, "payment", "payments");
  add(investments, "investment", "investments");
  return parts;
}
