import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { createClient } from "@/lib/supabase/server";
import { todayISO } from "@/lib/utils";
import { CustomInvoiceForm } from "./custom-invoice-form";

export const metadata: Metadata = { title: "New invoice" };

export default async function NewInvoicePage() {
  const supabase = await createClient();
  const { data } = await supabase.from("parties").select("id, name").eq("is_active", true).order("name");
  return (
    <>
      <PageHeader
        back={{ href: "/invoices", label: "Invoices" }}
        title="New invoice"
        description="For anything that is not a lot or a stock sale. Lot invoices are created from the lot's own page."
      />
      <CustomInvoiceForm parties={(data ?? []) as { id: string; name: string }[]} today={todayISO()} />
    </>
  );
}
