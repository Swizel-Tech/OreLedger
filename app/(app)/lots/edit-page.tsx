import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { createClient } from "@/lib/supabase/server";
import { goodsHref, type Lot } from "@/lib/types";
import { nowTime, todayISO } from "@/lib/utils";
import { loadLotFormData } from "./form-data";
import { LotForm } from "./lot-form";

/** Edit a delivery. Shared by Goods in (customers) and Purchases (Wendish). */
export async function EditGoods({ id, section }: { id: string; section: "lots" | "purchases" }) {
  const supabase = await createClient();
  const { data } = await supabase.from("lots").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const lot = data as Lot;
  const own = lot.source === "own_purchase";
  if (lot.voided_at) redirect(goodsHref(lot));
  if (own !== (section === "purchases")) redirect(goodsHref(lot, "/edit"));

  const formData = await loadLotFormData();
  return (
    <>
      <PageHeader back={{ href: goodsHref(lot), label: lot.lot_no }} title={`Edit ${lot.lot_no}`} description="Changes are recorded in the audit log." />
      <LotForm mode={own ? "purchase" : "customer"} lot={lot} {...formData} today={todayISO()} now={nowTime()} />
    </>
  );
}
