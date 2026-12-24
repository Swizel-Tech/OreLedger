import type { Metadata } from "next";
import { after } from "next/server";
import { PageHeader } from "@/components/page-header";
import { canUse, getAccess } from "@/lib/access";
import { dailyConfigured, loadHistory, loadPriceBoard, refreshPrices } from "@/lib/market-prices";
import { adminConfigured, createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { todayISO } from "@/lib/utils";
import { PricesView, pricesDescription } from "./prices-view";

export const metadata: Metadata = { title: "Mineral prices" };

export default async function PricesPage() {
  const [access, supabase] = await Promise.all([getAccess(), createClient()]);
  const isManager = canUse(access, "manager");
  const [board, history] = await Promise.all([loadPriceBoard(supabase), loadHistory(supabase)]);

  if (!board.ready) {
    return (
      <>
        <PageHeader title="Mineral prices" description={pricesDescription} />
        <p className="rounded-2xl border border-warn/30 bg-warn/8 px-5 py-4 text-sm">
          Needs the latest database update. Run <code className="font-mono">supabase/migrations/20261224000000_market_prices.sql</code> in the Supabase SQL editor, then reload.
        </p>
      </>
    );
  }

  // Keep prices current without anyone pressing a button: when a source is due and a manager opens the page,
  // the new figures are fetched after the page has been sent, and show on the next visit.
  if (board.due && board.quotes.length > 0 && isManager) {
    const db = adminConfigured() ? createAdminClient() : supabase;
    after(async () => {
      try {
        await refreshPrices(db);
      } catch {
        // Best effort: the daily schedule and the Refresh button cover a miss.
      }
    });
  }

  return (
    <PricesView board={board} history={history} isManager={isManager} canEditRate={canUse(access, "settings")} dailyOn={dailyConfigured()} today={todayISO()} />
  );
}
