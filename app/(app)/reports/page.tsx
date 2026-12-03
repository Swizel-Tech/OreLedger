import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Reports" };

export default function ReportsPage() {
  return (
    <ComingSoon
      title="Reports"
      phase={4}
      description="Summaries the ED can read at a glance or download."
      features={[
        "Inflow by week and month (kg in, by ore type)",
        "Output and recovery by mineral",
        "Profit per lot and per month",
        "Lots flagged by the weight check",
        "Receivables, payables and investor obligations",
      ]}
    />
  );
}
