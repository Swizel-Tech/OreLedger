import type { Metadata } from "next";
import { EditGoods } from "../../edit-page";

export const metadata: Metadata = { title: "Edit goods in" };

export default async function EditLotPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditGoods id={id} section="lots" />;
}
