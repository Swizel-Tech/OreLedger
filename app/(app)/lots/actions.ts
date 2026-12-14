"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireGoods } from "@/lib/access";
import { resolveContact } from "@/lib/contacts";
import { createClient } from "@/lib/supabase/server";
import type { FormState, LotSettlement, LotStatus } from "@/lib/types";
import { sendAlert } from "@/lib/email";
import { resolveMineral } from "@/lib/minerals";
import { todayISO } from "@/lib/utils";
import { optionalNumber, optionalPerson, optionalPhone, optionalPlate, optionalText } from "@/lib/validation";

const text = optionalText;

const lotSchema = z
  .object({
    arrival_date: z.iso.date("Enter the arrival date").refine((d) => d <= todayISO(), "The arrival date cannot be in the future"),
    arrival_time: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, "Enter the arrival time"),
    source: z.enum(["customer", "own_purchase"]),
    customer_id: z.string().transform((v) => (v === "" ? null : v)),
    supplier_id: z.string().transform((v) => (v === "" ? null : v)),
    settlement: z
      .enum(["", "separation_fee", "company_buyout", "raw_buyout"])
      .transform((v) => (v === "" ? null : v)),
    input_mineral_id: z.string().min(1, "Choose what is on the truck"),
    input_mineral_other: z.string(),
    gross_kg: z.coerce.number("Enter the gross weight").positive("Must be more than 0").max(200000, "That is more than 200 tonnes. Check the weight"),
    tare_kg: z.coerce.number("Enter a number").min(0, "Cannot be negative"),
    truck_plate: optionalPlate,
    driver_name: optionalPerson,
    driver_phone: optionalPhone,
    input_grade_pct: optionalNumber(0, 100, "Must be between 0 and 100"),
    input_grade_note: text(300),
    separation_rate_per_tonne: z.coerce.number("Enter a number").min(0, "Cannot be negative"),
    separation_fee_waived: z.boolean(),
    raw_price_per_kg: optionalNumber(0, 1e9, "Cannot be negative"),
    goods_price_per_tonne: optionalNumber(0, 1e10, "Cannot be negative"),
    notes: text(1000),
    purchase_id: z.string().transform((v) => (v === "" ? null : v)),
  })
  .superRefine((v, ctx) => {
    if (v.gross_kg <= v.tare_kg) {
      ctx.addIssue({ code: "custom", path: ["tare_kg"], message: "Tare must be less than the gross weight" });
    }
    if (v.source === "customer" && v.settlement === "raw_buyout" && v.raw_price_per_kg === null) {
      ctx.addIssue({ code: "custom", path: ["raw_price_per_kg"], message: "Enter the price per kg for the raw ore" });
    }
  });

export async function saveLot(id: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireGoods();
  const raw = Object.fromEntries(
    [
      "arrival_date", "arrival_time", "input_mineral_other", "purchase_id", "source", "customer_id", "supplier_id", "settlement", "input_mineral_id", "gross_kg", "tare_kg",
      "truck_plate", "driver_name", "driver_phone", "input_grade_pct", "input_grade_note",
      "separation_rate_per_tonne", "raw_price_per_kg", "goods_price_per_tonne", "notes",
    ].map((k) => [k, String(formData.get(k) ?? "")]),
  );
  const parsed = lotSchema.safeParse({
    ...raw,
    tare_kg: raw.tare_kg === "" ? "0" : raw.tare_kg,
    separation_rate_per_tonne: raw.separation_rate_per_tonne === "" ? "0" : raw.separation_rate_per_tonne,
    separation_fee_waived: formData.get("separation_fee_waived") === "on",
  });
  if (!parsed.success) {
    return { error: "Check the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  const { input_mineral_other, ...v } = parsed.data;
  const own = v.source === "own_purchase";
  const settlement: LotSettlement | null = own ? "company_own" : v.settlement;
  const row = {
    ...v,
    customer_id: own ? null : v.customer_id,
    supplier_id: own ? v.supplier_id : null,
    purchase_id: own ? v.purchase_id : null,
    settlement,
    raw_price_per_kg: settlement === "raw_buyout" ? v.raw_price_per_kg : null,
    goods_price_per_tonne: own ? v.goods_price_per_tonne : null,
  };

  const supabase = await createClient();
  const mineral = await resolveMineral(supabase, v.input_mineral_id, input_mineral_other, "input");
  if ("error" in mineral) {
    const key = v.input_mineral_id === "other" ? "input_mineral_other" : "input_mineral_id";
    return { error: "Check the highlighted fields.", fieldErrors: { [key]: [mineral.error] } };
  }
  row.input_mineral_id = mineral.id;

  // The customer or supplier: picked from contacts, or typed in and added to them now.
  const person = own
    ? await resolveContact(supabase, formData, "supplier_id", "supplier", { required: false, missing: "Pick the supplier or type their name" })
    : await resolveContact(supabase, formData, "customer_id", "customer", { required: true, missing: "Pick the customer or type their name" });
  if ("error" in person) return { error: "Check the highlighted fields.", fieldErrors: { [person.field]: [person.error] } };
  if (own) row.supplier_id = person.id;
  else row.customer_id = person.id;

  const save = (r: object) => (id ? supabase.from("lots").update(r).eq("id", id).is("voided_at", null).select("id") : supabase.from("lots").insert(r).select("id"));
  let { data, error } = await save(row);
  if (error && /goods_price_per_tonne|supplier_id/.test(error.message)) {
    // The latest database update has not been run yet: save without the newer columns.
    const { goods_price_per_tonne: _skip, supplier_id: _skip2, ...rest } = row;
    void _skip;
    void _skip2;
    ({ data, error } = await save(rest));
  }

  if (error) return { error: error.message };
  const lotId = data?.[0]?.id as string | undefined;
  if (!lotId) return { error: "Not saved. It may be void, or this account may not have access." };

  // Costs added on the delivery (transport, levies, loading) move with its date.
  if (id) {
    await supabase
      .from("expenses")
      .update({ expense_date: row.arrival_date })
      .eq("lot_id", lotId)
      .eq("description", "Cost on goods received")
      .is("voided_at", null)
      .neq("expense_date", row.arrival_date);
  }

  // Keep where the separated minerals go in step with how the lot settles.
  if (id && settlement) {
    const sync = await syncOutputs(supabase, lotId, settlement);
    if (sync) return { error: `Saved, but the separated minerals could not be updated: ${sync}` };
  }

  if (!id) {
    sendAlert(supabase, {
      subject: `Truck weighed in: ${(row.gross_kg - row.tare_kg) / 1000} tonnes`,
      heading: "A truck was weighed in",
      facts: [
        ["Net weight", `${((row.gross_kg - row.tare_kg) / 1000).toLocaleString("en-NG", { maximumFractionDigits: 3 })} tonnes`],
        ["From", own ? "Wendish stock" : "Customer"],
        ["Arrived", `${row.arrival_date} at ${row.arrival_time.slice(0, 5)}`],
      ],
      path: `${own ? "/purchases" : "/lots"}/${lotId}`,
      linkLabel: "Open it",
    });
  }

  revalidatePath("/lots");
  revalidatePath("/stock");
  revalidatePath("/purchases");
  redirect(`${own ? "/purchases" : "/lots"}/${lotId}`);
}

/**
 * Keeps where the separated minerals go in step with how the delivery settles.
 * "Customer pays the fee": everything goes back to them. "Wendish stock": everything is ours.
 * "Wendish buys": left alone, because Wendish may buy only some of them.
 */
async function syncOutputs(supabase: Awaited<ReturnType<typeof createClient>>, lotId: string, settlement: LotSettlement) {
  if (settlement !== "separation_fee" && settlement !== "company_own") return null;
  const { data: waste } = await supabase.from("minerals").select("id").eq("is_waste", true);
  const wasteIds = (waste ?? []).map((m) => m.id as string);
  let update = supabase
    .from("lot_outputs")
    .update(settlement === "separation_fee" ? { destination: "returned_to_customer", buy_price_per_kg: null } : { destination: "company_stock" })
    .eq("lot_id", lotId)
    .is("voided_at", null);
  if (wasteIds.length) update = update.not("mineral_id", "in", `(${wasteIds.join(",")})`);
  const { error } = await update;
  return error?.message ?? null;
}

/** Chooses how a customer's delivery settles, from its own page (for "decide later"). */
export async function setSettlement(lotId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireGoods();
  const choice = String(formData.get("settlement") ?? "");
  if (choice !== "separation_fee" && choice !== "company_buyout") return { error: "Choose one of the two options." };

  const supabase = await createClient();
  const { data: lot } = await supabase.from("lots").select("source, voided_at, status").eq("id", lotId).maybeSingle();
  if (!lot || lot.voided_at) return { error: "This delivery is void or missing." };
  if (lot.source !== "customer") return { error: "Only a customer's delivery has a settlement to choose." };
  const { count } = await supabase.from("invoices").select("id", { count: "exact", head: true }).eq("lot_id", lotId).is("voided_at", null);
  if (count) return { error: "An invoice already exists for this delivery. Void it first to change how it settles." };

  const { error } = await supabase.from("lots").update({ settlement: choice }).eq("id", lotId);
  if (error) return { error: error.message };
  const sync = await syncOutputs(supabase, lotId, choice);
  if (sync) return { error: sync };

  revalidatePath(`/lots/${lotId}`);
  revalidatePath(`/purchases/${lotId}`);
  revalidatePath("/lots");
  revalidatePath("/stock");
  return { ok: true };
}

/** One separated mineral: Wendish buys it (it enters stock) or it goes back to the customer. */
export async function setOutputBuy(outputId: string, lotId: string, formData: FormData) {
  await requireGoods();
  const buy = formData.get("buy") === "yes";
  const value = String(formData.get("buy_price_per_kg") ?? "").trim();
  const price = value === "" ? null : Number(value);
  if (price !== null && (!Number.isFinite(price) || price < 0)) return;

  const supabase = await createClient();
  const { data: lot } = await supabase.from("lots").select("settlement, voided_at").eq("id", lotId).maybeSingle();
  if (!lot || lot.voided_at || lot.settlement !== "company_buyout") return;
  await supabase
    .from("lot_outputs")
    .update(buy ? { destination: "company_stock", buy_price_per_kg: price } : { destination: "returned_to_customer", buy_price_per_kg: null })
    .eq("id", outputId)
    .eq("lot_id", lotId)
    .is("voided_at", null);
  revalidatePath(`/lots/${lotId}`);
  revalidatePath(`/purchases/${lotId}`);
  revalidatePath("/stock");
}

const costSchema = z.object({
  category: z.string().trim().min(2, "Say what the cost is").max(80, "Too long"),
  amount: z.coerce.number("Enter the amount").positive("Must be more than 0").max(1e10, "Too large"),
});

/**
 * Costs on one delivery: transport, loading, road fees, levies and anything else.
 * Several can be saved at once. Each is kept as an expense tied to the delivery, so it
 * shows on the delivery and counts in Expenses and Reports.
 */
export async function addLotCosts(lotId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireGoods();
  const names = formData.getAll("cost_name").map(String);
  const amounts = formData.getAll("cost_amount").map(String);
  const paidTo = String(formData.get("paid_to") ?? "").trim().slice(0, 160) || null;
  const rows: { category: string; amount: number }[] = [];
  for (let i = 0; i < names.length; i++) {
    if ((amounts[i] ?? "").trim() === "") continue; // an empty line is simply not a cost
    const parsed = costSchema.safeParse({ category: names[i], amount: amounts[i] });
    if (!parsed.success) return { error: `${names[i] || "A cost with no name"}: ${parsed.error.issues[0]?.message ?? "check this line"}` };
    rows.push(parsed.data);
  }
  if (rows.length === 0) return { error: "Enter an amount on at least one line." };

  const supabase = await createClient();
  const { data: lot } = await supabase.from("lots").select("arrival_date, voided_at").eq("id", lotId).maybeSingle();
  if (!lot || lot.voided_at) return { error: "This delivery is void or missing." };

  const { error } = await supabase.from("expenses").insert(rows.map((r) => ({ ...r, lot_id: lotId, expense_date: lot.arrival_date, paid_to: paidTo, description: "Cost on goods received" })));
  if (error) return { error: /row-level security/.test(error.message) ? "The database update for delivery costs has not been run yet." : error.message };

  revalidatePath(`/lots/${lotId}`);
  revalidatePath(`/purchases/${lotId}`);
  revalidatePath("/expenses");
  revalidatePath("/reports");
  return { ok: true };
}

export async function removeLotCost(expenseId: string, lotId: string) {
  await requireGoods();
  const supabase = await createClient();
  await supabase.from("expenses").update({ voided_at: new Date().toISOString(), void_reason: "Entered in error" }).eq("id", expenseId).eq("lot_id", lotId).is("voided_at", null);
  revalidatePath(`/lots/${lotId}`);
  revalidatePath(`/purchases/${lotId}`);
  revalidatePath("/expenses");
  revalidatePath("/reports");
}

const nextStatuses: LotStatus[] = ["received", "processing", "separated", "settled", "closed"];

export async function setLotStatus(lotId: string, status: LotStatus, _prev: FormState, formData?: FormData): Promise<FormState> {
  await requireGoods();
  void _prev;
  if (!nextStatuses.includes(status)) return { error: "Unknown status." };

  const supabase = await createClient();
  const { data: lot, error: loadError } = await supabase
    .from("lots")
    .select("settlement, separated_on, voided_at, net_kg")
    .eq("id", lotId)
    .maybeSingle();
  if (loadError || !lot) return { error: loadError?.message ?? "Delivery not found." };
  if (lot.voided_at) return { error: "This delivery is void." };

  if (status === "separated") {
    const { count } = await supabase
      .from("lot_outputs")
      .select("id", { count: "exact", head: true })
      .eq("lot_id", lotId)
      .is("voided_at", null);
    if (!count) return { error: "Record what came out of separation first." };
  }
  if ((status === "settled" || status === "closed") && !lot.settlement) {
    return { error: "Choose how it settles first, in the Settlement box." };
  }

  const patch: Record<string, unknown> = { status };
  if (status === "separated" && !lot.separated_on) {
    patch.separated_on = todayISO();
    patch.separated_at = new Date().toISOString();
  }

  // Wendish goods need not all be separated: some may be sold raw. Keep how much went in.
  if (status === "processing" && lot.settlement === "company_own") {
    const typed = String(formData?.get("separation_input_kg") ?? "").trim();
    if (typed !== "") {
      const kg = Number(typed);
      const net = Number(lot.net_kg);
      if (!Number.isFinite(kg) || kg <= 0) return { error: "Enter the weight going into separation." };
      if (kg > net + 0.0005) return { error: `That is more than the delivery (${net.toLocaleString("en-NG")} kg).` };
      patch.separation_input_kg = kg >= net - 0.0005 ? null : kg;
    }
  }

  let { error } = await supabase.from("lots").update(patch).eq("id", lotId);
  if (error && "separation_input_kg" in patch && /separation_input_kg/.test(error.message)) {
    if (patch.separation_input_kg !== null) return { error: "Separating only part of a delivery needs the latest database update. Run it, then try again." };
    delete patch.separation_input_kg;
    ({ error } = await supabase.from("lots").update(patch).eq("id", lotId));
  }
  if (error) return { error: error.message };
  revalidatePath("/stock");

  if (status === "separated") {
    const { data: check } = await supabase
      .from("lot_weight_check")
      .select("lot_no, flagged, variance_kg, variance_pct, recovery_pct")
      .eq("lot_id", lotId)
      .maybeSingle();
    if (check?.flagged) {
      sendAlert(supabase, {
        subject: `Weight check: ${check.lot_no} does not add up`,
        heading: `${check.lot_no}: the weights do not add up`,
        note: "What came out of separation does not match what went in, beyond the tolerance set in Settings.",
        facts: [
          ["Unaccounted", `${Number(check.variance_kg).toLocaleString("en-NG")} kg (${check.variance_pct}%)`],
          ["Recovery", `${check.recovery_pct}%`],
        ],
        path: `/lots/${lotId}`,
        linkLabel: "Open it",
      });
    }
  }

  revalidatePath("/lots");
  revalidatePath(`/lots/${lotId}`);
  revalidatePath(`/purchases/${lotId}`);
  return { ok: true };
}

export async function voidLot(lotId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireGoods();
  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 3) return { error: "Give a reason for voiding this delivery." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lots")
    .update({ voided_at: new Date().toISOString(), void_reason: reason, status: "void" })
    .eq("id", lotId)
    .is("voided_at", null)
    .select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "Not voided. It may already be void." };

  revalidatePath("/lots");
  revalidatePath("/stock");
  revalidatePath(`/lots/${lotId}`);
  revalidatePath(`/purchases/${lotId}`);
  return { ok: true };
}

const outputSchema = z.object({
  mineral_id: z.string().min(1, "Choose the mineral"),
  mineral_other: z.string(),
  weight_kg: z.coerce.number("Enter the weight").positive("Must be more than 0"),
  destination: z.enum(["returned_to_customer", "company_stock", "discarded"]),
  buy_price_per_kg: optionalNumber(0, 1e9, "Cannot be negative"),
  notes: text(300),
});

export async function addOutput(lotId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireGoods();
  const parsed = outputSchema.safeParse({
    mineral_id: String(formData.get("mineral_id") ?? ""),
    mineral_other: String(formData.get("mineral_other") ?? ""),
    weight_kg: String(formData.get("weight_kg") ?? ""),
    destination: String(formData.get("destination") ?? ""),
    buy_price_per_kg: String(formData.get("buy_price_per_kg") ?? ""),
    notes: String(formData.get("notes") ?? ""),
  });
  if (!parsed.success) {
    return { error: "Check the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  const supabase = await createClient();
  const { data: lot } = await supabase.from("lots").select("settlement, net_kg, voided_at, status").eq("id", lotId).maybeSingle();
  if (!lot || lot.voided_at) return { error: "This delivery is void or missing." };
  if (lot.settlement === "raw_buyout") return { error: "Raw ore bought as delivered is not separated." };
  if (lot.status === "received") return { error: "Start separation first, then enter what came out." };
  if (parsed.data.weight_kg > Number(lot.net_kg)) {
    return { error: "Check the highlighted fields.", fieldErrors: { weight_kg: ["That is more than the whole load weighed in"] } };
  }

  const { mineral_other, ...output } = parsed.data;
  const mineral = await resolveMineral(supabase, output.mineral_id, mineral_other, "output");
  if ("error" in mineral) {
    const key = output.mineral_id === "other" ? "mineral_other" : "mineral_id";
    return { error: "Check the highlighted fields.", fieldErrors: { [key]: [mineral.error] } };
  }

  const { error } = await supabase.from("lot_outputs").insert({
    lot_id: lotId,
    ...output,
    mineral_id: mineral.id,
    buy_price_per_kg: lot.settlement === "company_buyout" && output.destination === "company_stock" ? parsed.data.buy_price_per_kg : null,
  });
  if (error) return { error: error.message };

  revalidatePath(`/lots/${lotId}`);
  revalidatePath(`/purchases/${lotId}`);
  revalidatePath("/lots");
  revalidatePath("/stock");
  return { ok: true };
}

export async function setOutputPrice(outputId: string, lotId: string, formData: FormData) {
  await requireGoods();
  const value = String(formData.get("buy_price_per_kg") ?? "").trim();
  const price = value === "" ? null : Number(value);
  if (price !== null && (!Number.isFinite(price) || price < 0)) return;

  const supabase = await createClient();
  await supabase.from("lot_outputs").update({ buy_price_per_kg: price }).eq("id", outputId).eq("lot_id", lotId);
  revalidatePath(`/lots/${lotId}`);
  revalidatePath(`/purchases/${lotId}`);
}

export async function voidOutput(outputId: string, lotId: string, formData: FormData) {
  await requireGoods();
  const reason = String(formData.get("reason") ?? "").trim() || "Entered in error";
  const supabase = await createClient();
  await supabase
    .from("lot_outputs")
    .update({ voided_at: new Date().toISOString(), void_reason: reason })
    .eq("id", outputId)
    .eq("lot_id", lotId);
  revalidatePath(`/lots/${lotId}`);
  revalidatePath(`/purchases/${lotId}`);
  revalidatePath("/lots");
  revalidatePath("/stock");
}

/** Records that the customer has taken their goods away, or undoes it. They then leave customer stock. */
export async function setCollected(lotId: string, collected: boolean, _prev: FormState, formData?: FormData): Promise<FormState> {
  await requireGoods();
  void _prev;
  const note = String(formData?.get("note") ?? "").trim().slice(0, 200);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lots")
    .update({ collected_at: collected ? new Date().toISOString() : null, collected_note: collected && note ? note : null })
    .eq("id", lotId)
    .eq("source", "customer")
    .is("voided_at", null)
    .select("id");
  if (error) return { error: /collected_at/.test(error.message) ? "This needs the latest database update. Run it, then try again." : error.message };
  if (!data?.length) return { error: "Not saved. The delivery may be void." };
  revalidatePath(`/lots/${lotId}`);
  revalidatePath(`/purchases/${lotId}`);
  revalidatePath("/stock");
  return { ok: true };
}
