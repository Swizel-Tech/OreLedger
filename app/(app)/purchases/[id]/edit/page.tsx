import type { Metadata } from "next";
import { EditGoods } from "../../../lots/edit-page";

export const metadata: Metadata = { title: "Edit purchase" };

export default async function EditPurchasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditGoods id={id} section="purchases" />;
}
