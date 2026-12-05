import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { createClient } from "@/lib/supabase/server";
import { formatTonnes, todayISO } from "@/lib/utils";
import { InvestmentForm } from "../investment-form";

export const metadata: Metadata = { title: "New investment" };

export default async function NewInvestmentPage() {
  const supabase = await createClient();
  const [investors, lots] = await Promise.all([
    supabase.from("parties").select("id, name").contains("roles", ["investor"]).eq("is_active", true).order("name"),
    supabase.from("lots").select("id, lot_no, net_kg, arrival_date, mineral:minerals!lots_input_mineral_id_fkey(name)").is("voided_at", null).order("created_at", { ascending: false }).limit(60),
  ]);
  type LotRow = { id: string; lot_no: string; net_kg: number; arrival_date: string; mineral: { name: string } | null };
  const lotOptions = ((lots.data ?? []) as unknown as LotRow[]).map((l) => ({ id: l.id, lot_no: l.lot_no, label: `${l.mineral?.name ?? "Ore"}, ${formatTonnes(Number(l.net_kg))}` }));

  return (
    <>
      <PageHeader back={{ href: "/investors", label: "Investors" }} title="New investment" description="Record money an investor is putting in, what they get back and when." />
      <InvestmentForm investors={(investors.data ?? []) as { id: string; name: string }[]} lots={lotOptions} today={todayISO()} />
    </>
  );
}
