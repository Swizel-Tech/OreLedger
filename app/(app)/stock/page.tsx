import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Stock" };

export default function StockPage() {
  return (
    <ComingSoon
      title="Stock"
      phase={1}
      description="Minerals the company owns: separated buy-outs, raw ore bought as delivered, and the ED's own lots."
      features={[
        "Kg on hand per mineral, traced back to the lots it came from",
        "Adjustments with a written reason (no silent edits)",
        "Stock reduces automatically when a sale is recorded",
      ]}
    />
  );
}
