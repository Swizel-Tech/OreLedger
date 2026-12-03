import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Invoices" };

export default function InvoicesPage() {
  return (
    <ComingSoon
      title="Invoices"
      phase={2}
      description="The ED's invoice station: create, number, track and download as PDF."
      features={[
        "Separation fee invoices from a lot",
        "Buy-out settlement statements (what the company pays the customer)",
        "Sales invoices and free-form invoices",
        "Automatic numbering, paid / part-paid / unpaid status",
        "Branded PDF download",
      ]}
    />
  );
}
