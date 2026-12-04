import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Payments" };

export default function PaymentsPage() {
  return (
    <ComingSoon
      title="Payments"
      phase={2}
      description="Money in and money out, each linked to what it paid for."
      features={[
        "In: separation fees, sales",
        "Out: buy-out payouts (net of separation fee), raw ore purchases, Wendish's own ore purchases, investor dividends",
        "Method and reference (transfer, cash, POS)",
        "Who owes Wendish, and what Wendish owes",
      ]}
    />
  );
}
