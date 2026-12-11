"use client";

import Link from "next/link";
import { useState } from "react";
import { Scale, UserRound, Wallet } from "lucide-react";
import { MoneyInput } from "@/components/money-input";
import { Button, Field, FormSection, LinkButton, inputClass } from "@/components/ui";
import { useFormAction } from "@/components/use-form-action";
import type { Lot, LotSource } from "@/lib/types";
import { cn, formatKg, formatMoney, tonnesNumber } from "@/lib/utils";
import { hints, patterns } from "@/lib/validation";
import { saveLot } from "./actions";

type Option = { id: string; name: string };

const settlementChoices = [
  { value: "", label: "Decide later", hint: "Record the truck now and choose once the customer decides." },
  { value: "separation_fee", label: "Customer pays the separation fee", hint: "They collect the separated minerals." },
  { value: "company_buyout", label: "Wendish buys some or all of the separated minerals", hint: "You choose which ones after separation. The fee is deducted from what Wendish pays." },
  { value: "raw_buyout", label: "Wendish buys the raw ore", hint: "No separation and no fee. The ore goes into Wendish stock as delivered." },
];

function num(v: string) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export function LotForm({
  mode,
  lot,
  customers,
  suppliers,
  minerals,
  buyable,
  defaultRate,
  today,
  now,
  purchase,
}: {
  /** "customer": a customer's truck (Goods in). "purchase": goods Wendish bought (Purchases). */
  mode: "customer" | "purchase";
  lot?: Lot;
  customers: Option[];
  suppliers: Option[];
  minerals: Option[];
  buyable: Option[];
  defaultRate: number;
  today: string;
  now: string;
  /** Set when weighing in an ore purchase: the lot is tied to it. */
  purchase?: { id: string; purchase_no: string; mineral_id: string; quantity_kg: number };
}) {
  const { state, pending, onSubmit } = useFormAction(saveLot.bind(null, lot?.id ?? null));
  const e = state.fieldErrors ?? {};

  const source: LotSource = mode === "purchase" ? "own_purchase" : "customer";
  const home = mode === "purchase" ? "/purchases" : "/lots";
  const choices = mode === "purchase" ? buyable : minerals;
  const [settlement, setSettlement] = useState<string>(
    lot?.settlement && lot.settlement !== "company_own" ? lot.settlement : "",
  );
  const [mineral, setMineral] = useState(lot?.input_mineral_id ?? purchase?.mineral_id ?? "");
  // Trucks are weighed in tonnes. Kilograms are there for a small load.
  const startKg = lot?.gross_kg ?? purchase?.quantity_kg ?? null;
  const [unit, setUnit] = useState<"t" | "kg">(startKg !== null && Number(startKg) < 1000 ? "kg" : "t");
  const show = (kg: number | null | undefined, u: "t" | "kg") => (kg == null ? "" : String(u === "t" ? Math.round(Number(kg)) / 1000 : Number(kg)));
  const [gross, setGross] = useState(show(startKg, startKg !== null && Number(startKg) < 1000 ? "kg" : "t"));
  const [tare, setTare] = useState(show(lot?.tare_kg ?? 0, startKg !== null && Number(startKg) < 1000 ? "kg" : "t"));
  const [goodsPrice, setGoodsPrice] = useState(String(lot?.goods_price_per_tonne ?? ""));
  const toKg = (v: string) => Math.round(num(v) * (unit === "t" ? 1000 : 1) * 1000) / 1000;
  const switchUnit = (next: "t" | "kg") => {
    if (next === unit) return;
    const convert = (v: string) => (v === "" ? "" : String(next === "t" ? toKg(v) / 1000 : toKg(v)));
    setGross(convert(gross));
    setTare(convert(tare));
    setUnit(next);
  };
  const [rate, setRate] = useState(String(lot?.separation_rate_per_tonne ?? defaultRate));
  const [waived, setWaived] = useState(lot?.separation_fee_waived ?? false);
  const [rawPrice, setRawPrice] = useState(String(lot?.raw_price_per_kg ?? ""));

  const own = source === "own_purchase";
  const raw = !own && settlement === "raw_buyout";
  const grossKg = toKg(gross);
  const tareKg = toKg(tare);
  const net = Math.max(grossKg - tareKg, 0);
  const tareTooBig = gross !== "" && tareKg >= grossKg;
  const unitName = unit === "t" ? "tonnes" : "kg";
  const goodsValue = Math.round((net / 1000) * num(goodsPrice) * 100) / 100;
  const feeApplies = !own && !raw;
  const fee = feeApplies && !waived ? Math.round((net / 1000) * num(rate) * 100) / 100 : 0;
  const rawAmount = Math.round(net * num(rawPrice) * 100) / 100;

  return (
    <form onSubmit={onSubmit} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <input type="hidden" name="source" value={source} />
      <input type="hidden" name="purchase_id" value={lot?.purchase_id ?? purchase?.id ?? ""} />

      <div className="flex min-w-0 flex-col gap-6">
        <FormSection
          icon={UserRound}
          tone="slate"
          title={own ? "Bought from" : "Who brought it"}
          description={own ? "Who Wendish bought these goods from." : "The customer whose goods these are."}
        >
          {own ? (
            <div>
              <Field label="Supplier" error={e.supplier_id?.[0]} hint="Optional. Not listed? Add them under Customers & contacts as a supplier.">
                <select name="supplier_id" defaultValue={lot?.supplier_id ?? ""} className={inputClass}>
                  <option value="">Not recorded</option>
                  {suppliers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
              <p className="mt-4 rounded-xl bg-surface-2 px-4 py-3 text-sm text-muted">
                {purchase ? `Weighing in purchase ${purchase.purchase_no}. Enter what the shed scale reads. ` : ""}
                These goods go straight into Wendish stock. Ore can be separated later; a mineral bought to resell is ready to sell.
              </p>
            </div>
          ) : (
            <div>
              <Field
                label="Customer"
                required
                error={e.customer_id?.[0]}
                hint={customers.length === 0 ? undefined : "Not listed? Add them under Customers & contacts first."}
              >
                <select name="customer_id" required defaultValue={lot?.customer_id ?? ""} className={inputClass}>
                  <option value="">Choose a customer…</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
              {customers.length === 0 && (
                <p className="mt-2 text-sm text-warn">
                  No customers yet.{" "}
                  <Link href="/parties/new" className="font-medium underline">
                    Add one first
                  </Link>
                  .
                </p>
              )}
            </div>
          )}
        </FormSection>

        <FormSection icon={Scale} tone="brass" title="Weigh-in" description={own ? "What was bought, when it arrived, and what it weighed." : "What arrived, when, and what it weighed."}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Arrival date" required error={e.arrival_date?.[0]}>
              <input name="arrival_date" type="date" required max={today} defaultValue={lot?.arrival_date ?? today} className={inputClass} />
            </Field>
            <Field label="Arrival time" required error={e.arrival_time?.[0]}>
              <input name="arrival_time" type="time" required defaultValue={lot?.arrival_time?.slice(0, 5) ?? now} className={inputClass} />
            </Field>

            <Field label={own ? "What was bought" : "What is on the truck"} required error={e.input_mineral_id?.[0]} wide={mineral !== "other"}>
              <select name="input_mineral_id" required value={mineral} onChange={(ev) => setMineral(ev.target.value)} className={inputClass}>
                <option value="">Choose…</option>
                {choices.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
                <option value="other">Other (type the name)</option>
              </select>
            </Field>
            {mineral === "other" && (
              <Field label={own ? "Name of the ore or mineral" : "Name of the ore"} required error={e.input_mineral_other?.[0]} hint="It is added to the list for next time.">
                <input
                  name="input_mineral_other"
                  required
                  autoFocus
                  maxLength={60}
                  pattern={patterns.name}
                  title={hints.name}
                  placeholder="e.g. Manganese ore"
                  className={inputClass}
                />
              </Field>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
              <p className="text-sm font-medium">Weights are in</p>
              <div role="radiogroup" aria-label="Weight unit" className="glass inline-flex rounded-xl p-1">
                {(
                  [
                    ["t", "Tonnes"],
                    ["kg", "Kilograms (small load)"],
                  ] as const
                ).map(([value, label]) => (
                  <button key={value} type="button" role="radio" aria-checked={unit === value} onClick={() => switchUnit(value)} className={cn("rounded-lg px-3.5 py-1.5 text-sm font-medium transition", unit === value ? "bg-brand text-brand-ink shadow-sm" : "text-muted hover:text-ink")}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <input type="hidden" name="gross_kg" value={gross === "" ? "" : grossKg} />
            <input type="hidden" name="tare_kg" value={tare === "" ? "0" : tareKg} />
            <Field label={`Gross weight (${unitName})`} required error={e.gross_kg?.[0]} hint="Truck and load, or just the load if weighed alone.">
              <MoneyInput required decimals={3} value={gross} onValueChange={setGross} className={inputClass} />
            </Field>
            <Field
              label={`Tare weight (${unitName})`}
              error={e.tare_kg?.[0] ?? (tareTooBig ? "Tare must be less than the gross weight" : undefined)}
              hint="Empty truck. Leave 0 if the load was weighed alone."
            >
              <MoneyInput decimals={3} value={tare} onValueChange={setTare} className={cn(inputClass, tareTooBig && "border-danger")} />
            </Field>
            {own && (
              <Field label="Price paid per tonne (₦)" error={e.goods_price_per_tonne?.[0]} hint={goodsValue > 0 ? `Goods cost ${formatMoney(goodsValue)}. Transport, loading and other costs are added after saving.` : "What Wendish paid for the goods. Transport, loading and other costs are added after saving."} wide>
                <MoneyInput name="goods_price_per_tonne" value={goodsPrice} onValueChange={setGoodsPrice} className={inputClass} />
              </Field>
            )}

            <Field label="Truck plate number" error={e.truck_plate?.[0]}>
              <input name="truck_plate" defaultValue={lot?.truck_plate ?? ""} pattern={patterns.plate} title={hints.plate} placeholder="ABJ-123-XY" className={cn(inputClass, "uppercase placeholder:normal-case")} />
            </Field>
            <Field label="Driver's name" error={e.driver_name?.[0]}>
              <input name="driver_name" defaultValue={lot?.driver_name ?? ""} pattern={patterns.person} title={hints.person} className={inputClass} />
            </Field>
            <Field label="Driver's phone" error={e.driver_phone?.[0]}>
              <input name="driver_phone" type="tel" inputMode="tel" defaultValue={lot?.driver_phone ?? ""} pattern={patterns.phone} title={hints.phone} placeholder="0803 123 4567" className={inputClass} />
            </Field>
            <Field label="Grade at intake (%)" error={e.input_grade_pct?.[0]} hint="Optional. For the record only.">
              <input name="input_grade_pct" type="number" inputMode="decimal" step="0.01" min="0" max="100" defaultValue={lot?.input_grade_pct ?? ""} className={inputClass} />
            </Field>
            <Field label="Grade note" error={e.input_grade_note?.[0]} wide>
              <input name="input_grade_note" maxLength={300} defaultValue={lot?.input_grade_note ?? ""} className={inputClass} />
            </Field>
          </div>
        </FormSection>

        {!own && (
          <FormSection icon={Wallet} tone="copper" title="How it settles" description="Who pays whom once the work is done.">
            <div className="flex flex-col gap-2">
              {settlementChoices.map((c) => (
                <label
                  key={c.value}
                  className={cn(
                    "flex cursor-pointer gap-3 rounded-xl border-2 px-4 py-3 transition",
                    settlement === c.value ? "border-brand bg-brand/5" : "border-line hover:border-brand/40",
                  )}
                >
                  <input
                    type="radio"
                    name="settlement"
                    value={c.value}
                    checked={settlement === c.value}
                    onChange={() => setSettlement(c.value)}
                    className="mt-1 size-4 accent-[var(--brand)]"
                  />
                  <span>
                    <span className="block text-[15px] font-semibold">{c.label}</span>
                    <span className="block text-xs text-muted">{c.hint}</span>
                  </span>
                </label>
              ))}
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {raw ? (
                <Field label="Price for the raw ore (₦ per kg)" required error={e.raw_price_per_kg?.[0]}>
                  <MoneyInput name="raw_price_per_kg" required value={rawPrice} onValueChange={setRawPrice} className={inputClass} />
                </Field>
              ) : (
                <>
                  <Field label="Separation rate (₦ per tonne)" error={e.separation_rate_per_tonne?.[0]} hint="Pre-filled from Settings. Change it for this delivery if needed.">
                    <MoneyInput name="separation_rate_per_tonne" value={rate} onValueChange={setRate} className={inputClass} />
                  </Field>
                  <label className="flex items-center gap-2.5 self-center text-sm font-medium">
                    <input type="checkbox" name="separation_fee_waived" checked={waived} onChange={(ev) => setWaived(ev.target.checked)} className="size-4 accent-[var(--brand)]" />
                    Waive the fee on this delivery
                  </label>
                </>
              )}
            </div>
          </FormSection>
        )}

        <Field label="Notes" error={e.notes?.[0]}>
          <textarea name="notes" rows={2} maxLength={1000} defaultValue={lot?.notes ?? ""} className={inputClass} />
        </Field>
      </div>

      {/* Live scale readout: follows the form as the weights are typed. */}
      <aside className="lg:sticky lg:top-20">
        <div className="overflow-hidden rounded-2xl bg-side text-side-ink shadow-card">
          <div className="px-5 pb-5 pt-4">
            <p className="text-sm text-side-muted">Net weight</p>
            <p className="mt-1 flex items-baseline gap-2" aria-live="polite">
              <span className="font-display tabular text-6xl font-semibold leading-none text-white">{tonnesNumber(net)}</span>
              <span className="text-lg font-medium text-highlight">tonnes</span>
            </p>
            <p className="tabular mt-2 text-sm text-side-muted">
              {formatKg(net)} = {formatKg(grossKg)} gross − {formatKg(tareKg)} tare
            </p>
          </div>
          <dl className="divide-y divide-white/10 border-t border-white/10 text-sm">
            {own ? (
              <div className="flex justify-between gap-3 px-5 py-3">
                <dt className="text-side-muted">Goods cost</dt>
                <dd className="tabular font-semibold text-white">{goodsValue > 0 ? formatMoney(goodsValue) : "Price not entered"}</dd>
              </div>
            ) : raw ? (
              <div className="flex justify-between gap-3 px-5 py-3">
                <dt className="text-side-muted">Wendish pays</dt>
                <dd className="tabular font-semibold text-white">{formatMoney(rawAmount)}</dd>
              </div>
            ) : (
              <div className="flex justify-between gap-3 px-5 py-3">
                <dt className="text-side-muted">Separation fee</dt>
                <dd className="tabular font-semibold text-white">{waived ? "Waived" : formatMoney(fee)}</dd>
              </div>
            )}
          </dl>
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <Button type="submit" disabled={pending || tareTooBig} className="w-full py-3 text-[15px]">
            {pending ? "Saving…" : lot ? "Save changes" : own ? "Record purchase" : "Record goods in"}
          </Button>
          <LinkButton href={lot ? `${home}/${lot.id}` : home} variant="secondary" className="w-full">
            Cancel
          </LinkButton>
          {state.error && (
            <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">
              {state.error}
            </p>
          )}
        </div>
      </aside>
    </form>
  );
}
