import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { createClient } from "@/lib/supabase/server";
import type { Lot } from "@/lib/types";
import { nowTime, todayISO } from "@/lib/utils";
import { loadLotFormData } from "../../form-data";
import { LotForm } from "../../lot-form";

export const metadata: Metadata = { title: "Edit goods in" };

export default async function EditLotPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("lots").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const lot = data as Lot;
  if (lot.voided_at) redirect(`/lots/${id}`);

  const formData = await loadLotFormData();
  return (
    <>
      <PageHeader back={{ href: `/lots/${lot.id}`, label: lot.lot_no }} title={`Edit ${lot.lot_no}`} description="Changes are recorded in the audit log." />
      <LotForm lot={lot} {...formData} today={todayISO()} now={nowTime()} />
    </>
  );
}
