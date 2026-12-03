import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Lots" };

export default function LotsPage() {
  return (
    <ComingSoon
      title="Lots"
      phase={1}
      description="Every truckload gets a lot number (LOT-2026-0001) that follows it from weigh-in to settlement."
      features={[
        "Weigh-in: truck, driver, ore type, gross and tare weight",
        "Who brought it: a customer, or the ED's own purchase",
        "How it settles: customer pays the separation fee, company buys the separated minerals (fee deducted), or company buys the raw ore",
        "Separation fee: rate per tonne × net tonnes, waivable per lot",
        "Separation results: each mineral out and its weight (grade noted at intake only)",
        "Weight check: outputs + tailings against what came in, flagged past the tolerance",
        "Photos of the weighbridge ticket and number plate",
      ]}
    />
  );
}
