import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Expenses" };

export default function ExpensesPage() {
  return (
    <ComingSoon
      title="Expenses"
      phase={4}
      description="Running costs of the shed, optionally charged to a specific lot."
      features={[
        "Electricity / diesel, labour, transport, maintenance",
        "Linked to a lot to show that truck's real margin",
        "Monthly totals by category",
      ]}
    />
  );
}
