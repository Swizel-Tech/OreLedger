"use client";

import Link from "next/link";
import { useState } from "react";
import { Factory, Scale, Truck, UserRound, Wallet } from "lucide-react";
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
  { value: "company_buyout", label: "Wendish buys the separated minerals", hint: "The separation fee is deducted from the payout." },
  { value: "raw_buyout", label: "Wendish buys the raw ore", hint: "No separation and no fee. The ore goes into Wendish stock as delivered." },
];

function num(v: string) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export function LotForm({
  lot,
  customers,
  minerals,
  defaultRate,
  today,
  now,
  purchase,
}: {
  lot?: Lot;
  customers: Option[];
  minerals: Option[];
  defaultRate: number;
  today: string;
  now: string;
  /** Set when weighing in an ore purchase: the lot is tied to it. */
  purchase?: { id: string; purchase_no: string; mineral_id: string; quantity_kg: number };
}) {
  const { state, pending, onSubmit } = useFormAction(saveLot.bind(null, lot?.id ?? null));
  const e = state.fieldErrors ?? {};

  const [source, setSource] = useState<LotSource>(lot?.source ?? (purchase ? "own_purchase" : "customer"));
  const [settlement, setSettlement] = useState<string>(
    lot?.settlement && lot.settlement !== "company_own" ? lot.settlement : "",
  );
  const [mineral, setMineral] = useState(lot?.input_mineral_id ?? purchase?.mineral_id ?? "");
  const [gross, setGross] = useState(String(lot?.gross_kg ?? purchase?.quantity_kg ?? ""));
  const [tare, setTare] = useState(String(lot?.tare_kg ?? "0"));
  const [rate, setRate] = useState(String(lot?.separation_rate_per_tonne ?? defaultRate));
  const [waived, setWaived] = useState(lot?.separation_fee_waived ?? false);
  const [rawPrice, setRawPrice] = useState(String(lot?.raw_price_per_kg ?? ""));

  const own = source === "own_purchase";
  const raw = !own && settlement === "raw_buyout";
  const net = Math.max(num(gross) - num(tare), 0);
  const tareTooBig = gross !== "" && num(tare) >= num(gross);
  const feeApplies = !own && !raw;
  const fee = feeApplies && !waived ? Math.round((net / 1000) * num(rate) * 100) / 100 : 0;
  const rawAmount = Math.round(net * num(rawPrice) * 100) / 100;

  const sourceCard = (value: LotSource, label: string, hint: string, Icon: typeof Truck) => (
    <button
      type="button"
      onClick={() => setSource(value)}
      aria-pressed={source === value}
      className={cn(
        "flex flex-1 items-center gap-3 rounded-xl border-2 px-4 py-3 text-left transition",
        source === value ? "border-brand bg-brand/5" : "border-line bg-surface hover:border-brand/40",
      )}
    >
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", source === value ? "bg-brand text-brand-ink" : "bg-surface-2 text-muted")}>
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span>
        <span className="block text-[15px] font-semibold">{label}</span>
        <span className="block text-xs text-muted">{hint}</span>
      </span>
    </button>
  );

  return (
    <form onSubmit={onSubmit} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <input type="hidden" name="source" value={source} />
      <input type="hidden" name="purchase_id" value={lot?.purchase_id ?? purchase?.id ?? ""} />

      <div className="flex min-w-0 flex-col gap-6">
        <FormSection icon={UserRound} tone="slate" title="Who brought it" description="A customer's load, or ore Wendish bought for itself.">
          <div className="flex flex-col gap-3 sm:flex-row">
            {sourceCard("customer", "Customer", "Someone brought their ore in", Truck)}
            {sourceCard("own_purchase", "Wendish stock", "Ore Wendish bought itself", Factory)}
          </div>
          {own ? (
            <p className="mt-4 rounded-xl bg-surface-2 px-4 py-3 text-sm text-muted">
              {purchase ? `Weighing in purchase ${purchase.purchase_no}. Enter what the shed scale reads. ` : ""}
              No separation fee. Everything that comes out goes into Wendish stock.
            </p>
          ) : (
            <div className="mt-4">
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

        <FormSection icon={Scale} tone="brass" title="Weigh-in" description="What arrived, when, and what it weighed.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Arrival date" required error={e.arrival_date?.[0]}>
              <input name="arrival_date" type="date" required max={today} defaultValue={lot?.arrival_date ?? today} className={inputClass} />
            </Field>
            <Field label="Arrival time" required error={e.arrival_time?.[0]}>
              <input name="arrival_time" type="time" required defaultValue={lot?.arrival_time?.slice(0, 5) ?? now} className={inputClass} />
            </Field>

            <Field label="What is on the truck" required error={e.input_mineral_id?.[0]} wide={mineral !== "other"}>
              <select name="input_mineral_id" required value={mineral} onChange={(ev) => setMineral(ev.target.value)} className={inputClass}>
                <option value="">Choose…</option>
                {minerals.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
                <option value="other">Other (type the name)</option>
              </select>
            </Field>
            {mineral === "other" && (
              <Field label="Name of the ore" required error={e.input_mineral_other?.[0]} hint="It is added to the list for next time.">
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

            <Field label="Gross weight (kg)" required error={e.gross_kg?.[0]} hint="Truck and load, or just the load if weighed alone.">
              <input name="gross_kg" type="number" inputMode="decimal" step="0.001" min="0.001" max="200000" required value={gross} onChange={(ev) => setGross(ev.target.value)} className={inputClass} />
            </Field>
            <Field
              label="Tare weight (kg)"
              error={e.tare_kg?.[0] ?? (tareTooBig ? "Tare must be less than the gross weight" : undefined)}
              hint="Empty truck. Leave 0 if the load was weighed alone."
            >
              <input name="tare_kg" type="number" inputMode="decimal" step="0.001" min="0" value={tare} onChange={(ev) => setTare(ev.target.value)} className={cn(inputClass, tareTooBig && "border-danger")} />
            </Field>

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
                  <input name="raw_price_per_kg" type="number" inputMode="decimal" step="0.01" min="0" required value={rawPrice} onChange={(ev) => setRawPrice(ev.target.value)} className={inputClass} />
                </Field>
              ) : (
                <>
                  <Field label="Separation rate (₦ per tonne)" error={e.separation_rate_per_tonne?.[0]} hint="Pre-filled from Settings. Change it for this lot if needed.">
                    <input name="separation_rate_per_tonne" type="number" inputMode="decimal" step="0.01" min="0" value={rate} onChange={(ev) => setRate(ev.target.value)} className={inputClass} />
                  </Field>
                  <label className="flex items-center gap-2.5 self-center text-sm font-medium">
                    <input type="checkbox" name="separation_fee_waived" checked={waived} onChange={(ev) => setWaived(ev.target.checked)} className="size-4 accent-[var(--brand)]" />
                    Waive the fee on this lot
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
              {formatKg(net)} = {formatKg(num(gross))} gross − {formatKg(num(tare))} tare
            </p>
          </div>
          <dl className="divide-y divide-white/10 border-t border-white/10 text-sm">
            {own ? (
              <div className="flex justify-between gap-3 px-5 py-3">
                <dt className="text-side-muted">Separation fee</dt>
                <dd className="font-medium text-white">None (Wendish stock)</dd>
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
            {pending ? "Saving…" : lot ? "Save changes" : "Record lot"}
          </Button>
          <LinkButton href={lot ? `/lots/${lot.id}` : "/lots"} variant="secondary" className="w-full">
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
