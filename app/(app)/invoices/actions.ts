"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sendAlert } from "@/lib/email";
import { canUse, getAccess, requireFeature } from "@/lib/access";
import { resolveContact } from "@/lib/contacts";
import { createClient } from "@/lib/supabase/server";
import { invoiceTitles, type FormState, type InvoiceSummary } from "@/lib/types";
import { formatMoney, todayISO } from "@/lib/utils";
import { nameRule, optionalText } from "@/lib/validation";

function refreshMoney(invoiceId?: string) {
  revalidatePath("/invoices");
  revalidatePath("/payments");
  revalidatePath("/dashboard");
  revalidatePath("/stock");
  if (invoiceId) revalidatePath(`/invoices/${invoiceId}`);
}

/** Creates the invoice or settlement statement for a lot, or opens the one it already has. */
export async function createLotInvoice(lotId: string, _prev: FormState): Promise<FormState> {
  await requireFeature("invoices");
  void _prev;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_lot_invoice", { p_lot: lotId });
  if (error) return { error: error.message };

  const { data: inv } = await supabase.from("invoice_summary").select("*").eq("id", data).maybeSingle();
  const invoice = inv as InvoiceSummary | null;
  if (invoice && invoice.created_at > new Date(Date.now() - 15000).toISOString()) {
    sendAlert(supabase, {
      subject: `${invoiceTitles[invoice.kind]} ${invoice.invoice_no} issued`,
      heading: `${invoiceTitles[invoice.kind]} ${invoice.invoice_no} issued`,
      facts: [
        [invoice.direction === "in" ? "Customer owes" : "Wendish pays", formatMoney(Number(invoice.total))],
        ["Customer", invoice.party_name],
        ["Goods in", invoice.lot_no ?? "—"],
      ],
      path: `/invoices/${invoice.id}`,
      linkLabel: "Open the invoice",
    });
  }

  refreshMoney();
  revalidatePath(`/lots/${lotId}`);
  redirect(`/invoices/${data}`);
}

const paymentSchema = z.object({
  amount: z.coerce.number("Enter the amount").positive("Must be more than 0"),
  payment_date: z.iso.date("Enter the date").refine((d) => d <= todayISO(), "The date cannot be in the future"),
  method: z.enum(["transfer", "cash", "pos", "cheque", "other"], "Choose how it was paid"),
  reference: optionalText(80),
  notes: optionalText(300),
});

export async function recordPayment(invoiceId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireFeature("invoices");
  const parsed = paymentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: "Check the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  const supabase = await createClient();
  const { data: inv } = await supabase.from("invoice_summary").select("*").eq("id", invoiceId).maybeSingle();
  const invoice = inv as InvoiceSummary | null;
  if (!invoice || invoice.voided_at) return { error: "This invoice is void or missing." };
  if (parsed.data.amount > Number(invoice.balance) + 0.004) {
    return {
      error: "Check the highlighted fields.",
      fieldErrors: { amount: [`That is more than the balance of ${formatMoney(Number(invoice.balance))}`] },
    };
  }

  const { error } = await supabase.from("payments").insert({ ...parsed.data, invoice_id: invoiceId, direction: invoice.direction });
  if (error) return { error: error.message };

  const left = Number(invoice.balance) - parsed.data.amount;
  sendAlert(supabase, {
    subject: `${formatMoney(parsed.data.amount)} ${invoice.direction === "in" ? "received from" : "paid to"} ${invoice.party_name}`,
    heading: invoice.direction === "in" ? "Payment received" : "Payment made",
    facts: [
      ["Amount", formatMoney(parsed.data.amount)],
      [invoice.direction === "in" ? "From" : "To", invoice.party_name],
      ["For", `${invoice.invoice_no}${invoice.lot_no ? ` (${invoice.lot_no})` : ""}`],
      ["Still to pay", left <= 0.004 ? "Nothing. Paid in full." : formatMoney(left)],
    ],
    path: `/invoices/${invoiceId}`,
    linkLabel: "Open the invoice",
  });

  refreshMoney(invoiceId);
  return { ok: true };
}

export async function voidPayment(paymentId: string, invoiceId: string | null, formData: FormData) {
  // Payments are removed from an invoice or from an ore purchase.
  const access = await getAccess();
  if (!canUse(access, "invoices") && !canUse(access, "purchases")) redirect("/no-access");
  const reason = String(formData.get("reason") ?? "").trim() || "Entered in error";
  const supabase = await createClient();
  await supabase
    .from("payments")
    .update({ voided_at: new Date().toISOString(), void_reason: reason })
    .eq("id", paymentId)
    .is("voided_at", null);
  refreshMoney(invoiceId ?? undefined);
  revalidatePath("/purchases");
}

export async function voidInvoice(invoiceId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireFeature("invoices");
  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 3) return { error: "Give a reason for voiding this invoice." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("void_invoice", { p_invoice: invoiceId, p_reason: reason });
  if (error) return { error: error.message };

  refreshMoney(invoiceId);
  revalidatePath("/sales");
  return { ok: true };
}

const itemSchema = z.object({
  description: z.string().trim().min(2, "Describe each line").max(200),
  quantity: z.coerce.number().positive("Quantity must be more than 0"),
  unit: z.string().trim().max(20),
  unit_price: z.coerce.number().min(0, "Price cannot be negative"),
});

const customSchema = z.object({
  // Who it is made out to: a saved contact, a member of staff, or anyone else by name.
  to_kind: z.enum(["contact", "staff", "other"], "Choose who it is for"),
  party_id: z.string(),
  to_name: z.string().trim().max(160, "Too long"),
  pays_out: z.boolean(),
  issue_date: z.iso.date("Enter the invoice date"),
  due_date: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .refine((v) => v === null || z.iso.date().safeParse(v).success, "Enter a valid due date"),
  notes: optionalText(500),
  items: z.array(itemSchema).min(1, "Add at least one line"),
});

export async function saveCustomInvoice(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireFeature("invoices");
  let items: unknown = [];
  try {
    items = JSON.parse(String(formData.get("items") ?? "[]"));
  } catch {
    return { error: "The invoice lines could not be read. Try again." };
  }
  const parsed = customSchema.safeParse({
    to_kind: String(formData.get("to_kind") ?? "contact"),
    party_id: String(formData.get("party_id") ?? ""),
    to_name: String(formData.get("to_name") ?? ""),
    pays_out: formData.get("pays_out") === "out",
    issue_date: String(formData.get("issue_date") ?? ""),
    due_date: String(formData.get("due_date") ?? ""),
    notes: String(formData.get("notes") ?? ""),
    items,
  });
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { error: first?.message ?? "Check the form.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }
  const v = parsed.data;
  if (v.due_date && v.due_date < v.issue_date) return { error: "The due date cannot be before the invoice date." };

  const supabase = await createClient();
  let partyId = v.party_id;
  if (v.to_kind === "contact") {
    // Picked from contacts, or typed in and added to them now as "Other".
    const contact = await resolveContact(supabase, formData, "party_id", "other", { required: true, missing: "Pick who it is for or type their name", tagExisting: false });
    if ("error" in contact) return { error: "Check the highlighted fields.", fieldErrors: { [contact.field]: [contact.error] } };
    partyId = contact.id as string;
  } else {
    // Staff and one-off names are kept as contacts marked "Staff" or "Other", so the
    // invoice, its payments and its receipts all hang off one record. Reuse the name if it exists.
    const named = nameRule("Name").safeParse(v.to_name);
    if (!named.success) return { error: "Check the highlighted fields.", fieldErrors: { to_name: [named.error.issues[0]?.message ?? "Enter the name"] } };
    const { data: existing } = await supabase.from("parties").select("id, roles").ilike("name", named.data.replace(/[%_\\]/g, "\\$&")).limit(1).maybeSingle();
    if (existing) {
      partyId = existing.id;
      const roles = existing.roles as string[];
      if (!roles.includes(v.to_kind)) await supabase.from("parties").update({ roles: [...roles, v.to_kind] }).eq("id", existing.id);
    } else {
      const created = await supabase.from("parties").insert({ name: named.data, roles: [v.to_kind] }).select("id").single();
      if (created.error) {
        return { error: /party_role/.test(created.error.message) ? "The database update for staff and other invoices has not been run yet." : created.error.message };
      }
      partyId = created.data.id;
    }
  }

  const { data, error } = await supabase.rpc("create_custom_invoice", {
    p_pays_out: v.pays_out,
    p_party: partyId,
    p_issue: v.issue_date,
    p_due: v.due_date,
    p_notes: v.notes,
    p_items: v.items,
  });
  if (error) return { error: error.message };

  refreshMoney();
  redirect(`/invoices/${data}`);
}
