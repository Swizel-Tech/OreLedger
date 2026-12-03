import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Ore purchases" };

export default function PurchasesPage() {
  return (
    <ComingSoon
      title="Ore purchases"
      phase={2}
      description="Ore the ED buys himself, recorded before it is separated."
      features={[
        "Where it was bought, from whom, and the quantity",
        "Purchase price, transport and other costs",
        "Linked to its lot, so the profit on each truck is visible",
      ]}
    />
  );
}
