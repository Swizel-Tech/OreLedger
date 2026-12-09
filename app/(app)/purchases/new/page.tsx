import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { createClient } from "@/lib/supabase/server";
import { todayISO } from "@/lib/utils";
import { PurchaseForm } from "./purchase-form";

export const metadata: Metadata = { title: "New purchase" };

export default async function NewPurchasePage() {
  const supabase = await createClient();
  const [suppliers, minerals] = await Promise.all([
    supabase.from("parties").select("id, name").contains("roles", ["supplier"]).eq("is_active", true).order("name"),
    supabase.from("minerals").select("id, name").eq("can_be_input", true).eq("is_active", true).order("name"),
  ]);
  return (
    <>
      <PageHeader
        back={{ href: "/purchases", label: "Ore purchases" }}
        title="New purchase"
        description="Ore Wendish is buying for its own stock. Weigh it in under Goods in when it reaches the shed."
      />
      <PurchaseForm
        suppliers={(suppliers.data ?? []) as { id: string; name: string }[]}
        minerals={(minerals.data ?? []) as { id: string; name: string }[]}
        today={todayISO()}
      />
    </>
  );
}
