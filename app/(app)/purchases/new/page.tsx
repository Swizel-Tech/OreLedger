import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { createClient } from "@/lib/supabase/server";
import { nowTime, todayISO } from "@/lib/utils";
import { loadLotFormData } from "../../lots/form-data";
import { LotForm } from "../../lots/lot-form";

export const metadata: Metadata = { title: "New purchase" };

export default async function NewPurchasePage({ searchParams }: { searchParams: Promise<{ purchase?: string }> }) {
  const { purchase: purchaseId } = await searchParams;
  const data = await loadLotFormData();

  // An earlier purchase that was never weighed in can still be brought in from its own page.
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
      <PageHeader
        back={{ href: "/purchases", label: "Purchases" }}
        title="New purchase"
        description="Ore or a finished mineral Wendish is buying. It goes into Wendish stock as soon as you save."
      />
      <LotForm mode="purchase" {...data} today={todayISO()} now={nowTime()} purchase={purchase} />
    </>
  );
}
