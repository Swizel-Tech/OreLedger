import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Sales" };

export default function SalesPage() {
  return (
    <ComingSoon
      title="Sales"
      phase={2}
      description="The ED reselling separated minerals from company stock."
      features={[
        "Buyer, mineral, weight, grade and price per kg",
        "Optional link to the source lot for traceability",
        "Creates the sales invoice in one step",
      ]}
    />
  );
}
