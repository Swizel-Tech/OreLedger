import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Investors" };

export default function InvestorsPage() {
  return (
    <ComingSoon
      title="Investors"
      phase={3}
      description="Money invested in the shed, tied to the specific lots it funds."
      features={[
        "Amount, start date, term and what it is invested in",
        "Flexible terms: fixed return or profit share, paid weekly, monthly or at maturity",
        "An invoice for every investment",
        "Linked to specific lots",
        "Alerts before payouts and maturity",
        "Investor statement as PDF",
      ]}
    />
  );
}
