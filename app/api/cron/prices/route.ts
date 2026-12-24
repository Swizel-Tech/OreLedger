import { NextResponse, type NextRequest } from "next/server";
import { refreshPrices } from "@/lib/market-prices";
import { adminConfigured, createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 60;

/**
 * Called once a day by Vercel (see vercel.json) so prices stay current even
 * when nobody opens the Prices page. Vercel sends CRON_SECRET as a bearer
 * token; without that secret set, or with the wrong one, nothing runs.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  }
  if (!adminConfigured()) return NextResponse.json({ error: "SUPABASE_SECRET_KEY is not set" }, { status: 503 });
  try {
    return NextResponse.json(await refreshPrices(createAdminClient()));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 });
  }
}
