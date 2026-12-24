"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireFeature } from "@/lib/access";
import { refreshPrices } from "@/lib/market-prices";
import { adminConfigured, createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/types";
import { todayISO } from "@/lib/utils";
import { optionalText } from "@/lib/validation";

/** The strip sits in the layout of every page, so everything is refreshed, not only /prices. */
function refresh() {
  revalidatePath("/", "layout");
}

/** "Refresh now": reads every source again, whatever was read last. Owner and admins only. */
export async function refreshNow(): Promise<FormState> {
  await requireFeature("manager");
  try {
    const result = await refreshPrices(adminConfigured() ? createAdminClient() : await createClient(), true);
    const problems = [result.imf?.error, result.daily?.error].filter(Boolean);
    refresh();
    if (problems.length > 0 && !(result.imf?.saved || result.daily?.saved)) return { error: `No new prices came in. ${problems.join(". ")}. Try again in a few minutes.` };
    if (problems.length > 0) return { ok: true, error: `Some prices came in, but: ${problems.join(". ")}.` };
    return { ok: true };
  } catch (e) {
    const message = e instanceof Error ? e.message : "";
    return { error: /schema cache|does not exist|market_price/i.test(message) ? "Prices need the latest database update first." : `Could not refresh prices. ${message}` };
  }
}

const rateSchema = z.object({
  usd_ngn_rate: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : Number(v)))
    .refine((v) => v === null || (Number.isFinite(v) && v > 0 && v < 1_000_000), "Enter the naira for one dollar, e.g. 1,550"),
});

/** The dollar rate used to show world prices in naira. Empty switches the naira figures off. */
export async function saveRate(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireFeature("settings");
  const parsed = rateSchema.safeParse({ usd_ngn_rate: String(formData.get("usd_ngn_rate") ?? "") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Enter a valid rate" };
  const supabase = await createClient();
  const { error } = await supabase.from("settings").update(parsed.data).eq("id", true);
  if (error) return { error: /usd_ngn_rate|schema cache/i.test(error.message) ? "The rate needs the latest database update first." : error.message };
  refresh();
  return { ok: true };
}

const price = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : Number(v)))
  .refine((v) => v === null || (Number.isFinite(v) && v > 0 && v <= 1e12), "Enter a price above 0");

const localSchema = z
  .object({
    mineral_id: z.uuid("Choose the mineral"),
    buy: price,
    sell: price,
    effective_from: z.iso.date("Enter the date").refine((d) => d <= todayISO(), "The date cannot be in the future"),
    notes: optionalText(300),
  })
  .refine((v) => v.buy !== null || v.sell !== null, { path: ["buy"], message: "Enter the buying price, the selling price, or both" });

/**
 * Sets the shed's own price for a mineral. Each save is a new entry, so the
 * earlier prices stay as history and the page can show whether it went up or down.
 */
export async function saveLocalPrice(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireFeature("manager");
  const get = (key: string) => String(formData.get(key) ?? "");
  const parsed = localSchema.safeParse({ mineral_id: get("mineral_id"), buy: get("buy"), sell: get("sell"), effective_from: get("effective_from"), notes: get("notes") });
  if (!parsed.success) return { error: "Check the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  const v = parsed.data;
  const rows = (["buy", "sell"] as const)
    .filter((side) => v[side] !== null)
    .map((side) => ({
      mineral_id: v.mineral_id,
      side,
      price_per_tonne: v[side],
      // The original column, per kilogram, is kept in step.
      price_per_kg: Math.round((v[side]! / 1000) * 100) / 100,
      effective_from: v.effective_from,
      notes: v.notes,
    }));
  const supabase = await createClient();
  const { error } = await supabase.from("mineral_prices").insert(rows);
  if (error) return { error: /price_per_tonne|schema cache/i.test(error.message) ? "Local prices need the latest database update first." : error.message };
  refresh();
  return { ok: true };
}
