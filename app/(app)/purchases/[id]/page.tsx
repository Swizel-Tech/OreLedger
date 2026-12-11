import type { Metadata } from "next";
import { LotDetail } from "../../lots/lot-detail";

export const metadata: Metadata = { title: "Purchase" };

export default async function PurchasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LotDetail id={id} section="purchases" />;
}
