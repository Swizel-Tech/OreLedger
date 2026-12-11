import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { nowTime, todayISO } from "@/lib/utils";
import { loadLotFormData } from "../form-data";
import { LotForm } from "../lot-form";

export const metadata: Metadata = { title: "Receive goods" };

export default async function NewLotPage() {
  const data = await loadLotFormData();
  return (
    <>
      <PageHeader
        back={{ href: "/lots", label: "Goods in" }}
        title="Receive goods"
        description="A customer's truckload at the scale. It gets its reference number when you save. Goods Wendish buys are recorded under Purchases."
      />
      <LotForm mode="customer" {...data} today={todayISO()} now={nowTime()} />
    </>
  );
}
