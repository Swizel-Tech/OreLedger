import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { loadContacts } from "@/lib/contacts";
import { loadPlanRates } from "@/lib/plan-rates";
import { createClient } from "@/lib/supabase/server";
import { formatTonnes, todayISO } from "@/lib/utils";
import { InvestmentForm } from "../investment-form";

export const metadata: Metadata = { title: "New investment" };

export default async function NewInvestmentPage() {
  const supabase = await createClient();
  const [contacts, rates, lots] = await Promise.all([
    loadContacts(supabase),
    loadPlanRates(supabase),
    supabase.from("lots").select("id, lot_no, net_kg, arrival_date, mineral:minerals(name)").is("voided_at", null).order("created_at", { ascending: false }).limit(60),
  ]);
  type LotRow = { id: string; lot_no: string; net_kg: number; arrival_date: string; mineral: { name: string } | null };
  const lotOptions = ((lots.data ?? []) as unknown as LotRow[]).map((l) => ({ id: l.id, lot_no: l.lot_no, label: `${l.mineral?.name ?? "Ore"}, ${formatTonnes(Number(l.net_kg))}` }));

  return (
    <>
      <PageHeader back={{ href: "/investors", label: "Investors" }} title="New investment" description="Pick the plan, how long, and the amount. The summary shows what the investor gets back." />
      <InvestmentForm contacts={contacts} lots={lotOptions} today={todayISO()} rates={rates} />
    </>
  );
}
