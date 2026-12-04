import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { createClient } from "@/lib/supabase/server";
import { todayISO } from "@/lib/utils";
import { SaleForm } from "./sale-form";

export const metadata: Metadata = { title: "New sale" };

export default async function NewSalePage() {
  const supabase = await createClient();
  const [buyers, stock] = await Promise.all([
    supabase.from("parties").select("id, name").contains("roles", ["buyer"]).eq("is_active", true).order("name"),
    supabase.from("stock_on_hand").select("*").gt("on_hand_kg", 0).order("name"),
  ]);
  return (
    <>
      <PageHeader
        back={{ href: "/sales", label: "Sales" }}
        title="New sale"
        description="Sell minerals from Wendish stock. The invoice is created for you."
      />
      <SaleForm
        buyers={(buyers.data ?? []) as { id: string; name: string }[]}
        stock={((stock.data ?? []) as { mineral_id: string; name: string; on_hand_kg: number }[]).map((s) => ({ ...s, on_hand_kg: Number(s.on_hand_kg) }))}
        today={todayISO()}
      />
    </>
  );
}
