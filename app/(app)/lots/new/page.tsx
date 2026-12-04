import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { nowTime, todayISO } from "@/lib/utils";
import { loadLotFormData } from "../form-data";
import { LotForm } from "../lot-form";

export const metadata: Metadata = { title: "New lot" };

export default async function NewLotPage() {
  const data = await loadLotFormData();
  return (
    <>
      <PageHeader back={{ href: "/lots", label: "Lots" }} title="New lot" description="Record a truckload at the scale. It gets its lot number when you save." />
      <LotForm {...data} today={todayISO()} now={nowTime()} />
    </>
  );
}
