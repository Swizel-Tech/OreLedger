import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { createClient } from "@/lib/supabase/server";
import { nowTime, todayISO } from "@/lib/utils";
import { loadLotFormData } from "../form-data";
import { LotForm } from "../lot-form";

export const metadata: Metadata = { title: "Receive goods" };

export default async function NewLotPage({ searchParams }: { searchParams: Promise<{ purchase?: string }> }) {
  const { purchase: purchaseId } = await searchParams;
  const data = await loadLotFormData();

  let purchase: { id: string; purchase_no: string; mineral_id: string; quantity_kg: number } | undefined;
  if (purchaseId) {
    const supabase = await createClient();
    const { data: row } = await supabase
      .from("purchase_summary")
      .select("id, purchase_no, mineral_id, quantity_kg, lot_id, voided_at")
      .eq("id", purchaseId)
      .maybeSingle();
    if (row && !row.lot_id && !row.voided_at) {
      purchase = { id: row.id, purchase_no: row.purchase_no, mineral_id: row.mineral_id, quantity_kg: Number(row.quantity_kg) };
    }
  }
  return (
    <>
      <PageHeader back={{ href: "/lots", label: "Goods in" }} title="Receive goods" description="Record a truckload at the scale. It gets its reference number when you save." />
      <LotForm {...data} today={todayISO()} now={nowTime()} purchase={purchase} />
    </>
  );
}
