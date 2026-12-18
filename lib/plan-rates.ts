import "server-only";
import type { createClient } from "@/lib/supabase/server";

/** The plan rates from Settings. Defaults apply until the database update has been run. */
export async function loadPlanRates(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data } = await supabase.from("settings").select("*").maybeSingle();
  const row = (data ?? {}) as { invest_fixed_rate_pa?: number | null; invest_fixed_rate_min?: number | null; invest_flexible_rate_pa?: number | null; invest_wht_pct?: number | null };
  const fixed = row.invest_fixed_rate_pa != null ? Number(row.invest_fixed_rate_pa) : 40;
  return {
    /** The fixed plan is a range: the highest and lowest yearly rate that can be agreed with an investor. */
    fixed,
    fixedMin: Math.min(row.invest_fixed_rate_min != null ? Number(row.invest_fixed_rate_min) : 30, fixed),
    flexible: row.invest_flexible_rate_pa != null && Number(row.invest_flexible_rate_pa) > 0 ? Number(row.invest_flexible_rate_pa) : null,
    wht: row.invest_wht_pct != null ? Number(row.invest_wht_pct) : 10,
  };
}

export type PlanRates = Awaited<ReturnType<typeof loadPlanRates>>;
