import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { loadContacts } from "@/lib/contacts";
import { createClient } from "@/lib/supabase/server";
import { todayISO } from "@/lib/utils";
import { CustomInvoiceForm } from "./custom-invoice-form";

export const metadata: Metadata = { title: "New invoice" };

export default async function NewInvoicePage() {
  const supabase = await createClient();
  const [contacts, staffRes, staffContacts] = await Promise.all([
    loadContacts(supabase),
    // Payroll may be switched off for this person; then the name is simply typed.
    supabase.from("staff").select("full_name").eq("active", true).order("full_name"),
    supabase.from("parties").select("name").contains("roles", ["staff"]),
  ]);
  const staffNames = [...new Set([...(staffRes.data ?? []).map((s) => s.full_name as string), ...(staffContacts.data ?? []).map((s) => s.name as string)])];
  return (
    <>
      <PageHeader
        back={{ href: "/invoices", label: "Invoices" }}
        title="New invoice"
        description="For anything that is not goods received or a stock sale, made out to a contact, a member of staff or anyone else. Invoices for goods received are created from the delivery's own page."
      />
      <CustomInvoiceForm staffNames={staffNames} contacts={contacts} today={todayISO()} />
    </>
  );
}
