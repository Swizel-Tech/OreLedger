import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Customers & contacts" };

export default function PartiesPage() {
  return (
    <ComingSoon
      title="Customers & contacts"
      phase={1}
      description="Everyone the shed deals with: customers who bring ore, suppliers the ED buys from, buyers and investors."
      features={[
        "One record per person or company, with phone, email and address",
        "Roles: customer, supplier, buyer, investor (one contact can hold several)",
        "History of their lots, invoices and payments",
      ]}
    />
  );
}
