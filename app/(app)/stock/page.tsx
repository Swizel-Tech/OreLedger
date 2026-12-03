import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Stock" };

export default function StockPage() {
  return (
    <ComingSoon
      title="Stock"
      phase={1}
      description="Separated minerals the company owns, by mineral, from buy-outs and the ED's own lots."
      features={[
        "Kg on hand per mineral, traced back to the lots it came from",
        "Average grade per mineral",
        "Adjustments with a written reason (no silent edits)",
        "Stock reduces automatically when a sale is recorded",
      ]}
    />
  );
}
