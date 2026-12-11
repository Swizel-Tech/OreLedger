import type { Metadata } from "next";
import { LotDetail } from "../lot-detail";

export const metadata: Metadata = { title: "Goods in" };

export default async function LotPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LotDetail id={id} section="lots" />;
}
