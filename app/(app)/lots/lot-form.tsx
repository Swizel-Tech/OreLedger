"use client";

import Link from "next/link";
import { useState } from "react";
import { useFormAction } from "@/components/use-form-action";
import { Button, Field, LinkButton, inputClass } from "@/components/ui";
import type { Lot, LotSource } from "@/lib/types";
import { cn, formatKg, formatMoney } from "@/lib/utils";
import { saveLot } from "./actions";

type Option = { id: string; name: string };

const settlementChoices = [
  { value: "", label: "Decide later", hint: "Record the truck now and choose once the customer decides." },
  { value: "separation_fee", label: "Customer pays the separation fee", hint: "They collect the separated minerals." },
  { value: "company_buyout", label: "Company buys the separated minerals", hint: "The separation fee is deducted from the payout." },
  { value: "raw_buyout", label: "Company buys the raw ore", hint: "No separation and no fee. The ore goes into stock as delivered." },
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
}: {
  lot?: Lot;
  customers: Option[];
  minerals: Option[];
  defaultRate: number;
  today: string;
}) {
  const { state, pending, onSubmit } = useFormAction(saveLot.bind(null, lot?.id ?? null));
  const e = state.fieldErrors ?? {};

  const [source, setSource] = useState<LotSource>(lot?.source ?? "customer");
  const [settlement, setSettlement] = useState<string>(
    lot?.settlement && lot.settlement !== "company_own" ? lot.settlement : "",
  );
  const [gross, setGross] = useState(String(lot?.gross_kg ?? ""));
  const [tare, setTare] = useState(String(lot?.tare_kg ?? "0"));
  const [rate, setRate] = useState(String(lot?.separation_rate_per_tonne ?? defaultRate));
  const [waived, setWaived] = useState(lot?.separation_fee_waived ?? false);
  const [rawPrice, setRawPrice] = useState(String(lot?.raw_price_per_kg ?? ""));

  const own = source === "own_purchase";
  const raw = !own && settlement === "raw_buyout";
  const net = Math.max(num(gross) - num(tare), 0);
  const feeApplies = !own && !raw;
  const fee = feeApplies && !waived ? Math.round((net / 1000) * num(rate) * 100) / 100 : 0;

  const sourceButton = (value: LotSource, label: string) => (
    <button
      type="button"
      onClick={() => setSource(value)}
      aria-pressed={source === value}
      className={cn(
        "flex-1 rounded-lg border px-3 py-2.5 text-sm font-medium transition",
        source === value ? "border-brand bg-brand text-brand-ink" : "border-line bg-surface text-muted hover:text-ink",
      )}
    >
      {label}
    </button>
  );

  return (
    <form onSubmit={onSubmit} className="flex max-w-3xl flex-col gap-6">
      <input type="hidden" name="source" value={source} />

      <fieldset className="rounded-xl border border-line bg-surface p-5">
        <legend className="px-1 text-sm font-semibold">Who brought it</legend>
        <div className="flex gap-2">
          {sourceButton("customer", "A customer")}
          {sourceButton("own_purchase", "The ED's own ore")}
        </div>
        {own ? (
          <p className="mt-3 text-sm text-muted">
            No separation fee. Everything that comes out goes into company stock.
          </p>
        ) : (
          <div className="mt-4">
            <Field
              label="Customer"
              error={e.customer_id?.[0]}
              hint={customers.length === 0 ? undefined : "Not listed? Add them under Customers & contacts first."}
            >
              <select name="customer_id" defaultValue={lot?.customer_id ?? ""} className={inputClass}>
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
      </fieldset>

      <fieldset className="rounded-xl border border-line bg-surface p-5">
        <legend className="px-1 text-sm font-semibold">Weigh-in</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Arrival date" error={e.arrival_date?.[0]}>
            <input name="arrival_date" type="date" required defaultValue={lot?.arrival_date ?? today} className={inputClass} />
          </Field>
          <Field label="What is on the truck" error={e.input_mineral_id?.[0]}>
            <select name="input_mineral_id" required defaultValue={lot?.input_mineral_id ?? ""} className={inputClass}>
              <option value="">Choose…</option>
              {minerals.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Gross weight (kg)" error={e.gross_kg?.[0]} hint="Truck and load, or just the load if weighed alone.">
            <input name="gross_kg" type="number" step="0.001" min="0" required value={gross} onChange={(ev) => setGross(ev.target.value)} className={inputClass} />
          </Field>
          <Field label="Tare weight (kg)" error={e.tare_kg?.[0]} hint="Empty truck. Leave 0 if the load was weighed alone.">
            <input name="tare_kg" type="number" step="0.001" min="0" value={tare} onChange={(ev) => setTare(ev.target.value)} className={inputClass} />
          </Field>
          <p className="tabular rounded-lg bg-surface-2 px-3 py-2.5 text-sm sm:col-span-2">
            Net weight: <span className="font-semibold">{formatKg(net)}</span>{" "}
            <span className="text-muted">({(net / 1000).toLocaleString("en-NG", { maximumFractionDigits: 3 })} tonnes)</span>
          </p>
          <Field label="Truck plate number" error={e.truck_plate?.[0]}>
            <input name="truck_plate" defaultValue={lot?.truck_plate ?? ""} className={inputClass} />
          </Field>
          <Field label="Driver's name" error={e.driver_name?.[0]}>
            <input name="driver_name" defaultValue={lot?.driver_name ?? ""} className={inputClass} />
          </Field>
          <Field label="Driver's phone" error={e.driver_phone?.[0]}>
            <input name="driver_phone" type="tel" defaultValue={lot?.driver_phone ?? ""} className={inputClass} />
          </Field>
          <Field label="Grade at intake (%)" error={e.input_grade_pct?.[0]} hint="Optional. For the record only.">
            <input name="input_grade_pct" type="number" step="0.01" min="0" max="100" defaultValue={lot?.input_grade_pct ?? ""} className={inputClass} />
          </Field>
          <Field label="Grade note" error={e.input_grade_note?.[0]} wide>
            <input name="input_grade_note" defaultValue={lot?.input_grade_note ?? ""} className={inputClass} />
          </Field>
        </div>
      </fieldset>

      {!own && (
        <fieldset className="rounded-xl border border-line bg-surface p-5">
          <legend className="px-1 text-sm font-semibold">How it settles</legend>
          <div className="flex flex-col gap-2">
            {settlementChoices.map((c) => (
              <label
                key={c.value}
                className={cn(
                  "flex cursor-pointer gap-3 rounded-lg border px-3 py-2.5",
                  settlement === c.value ? "border-brand bg-brand/5" : "border-line",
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
                  <span className="block text-sm font-medium">{c.label}</span>
                  <span className="block text-xs text-muted">{c.hint}</span>
                </span>
              </label>
            ))}
          </div>

          {raw ? (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Price for the raw ore (₦ per kg)" error={e.raw_price_per_kg?.[0]}>
                <input name="raw_price_per_kg" type="number" step="0.01" min="0" value={rawPrice} onChange={(ev) => setRawPrice(ev.target.value)} className={inputClass} />
              </Field>
              <p className="tabular self-end rounded-lg bg-surface-2 px-3 py-2.5 text-sm">
                Company pays: <span className="font-semibold">{formatMoney(Math.round(net * num(rawPrice) * 100) / 100)}</span>
              </p>
            </div>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Separation rate (₦ per tonne)" error={e.separation_rate_per_tonne?.[0]} hint="Pre-filled from Settings. Change it for this lot if needed.">
                <input name="separation_rate_per_tonne" type="number" step="0.01" min="0" value={rate} onChange={(ev) => setRate(ev.target.value)} className={inputClass} />
              </Field>
              <div className="flex flex-col justify-end gap-2">
                <p className="tabular rounded-lg bg-surface-2 px-3 py-2.5 text-sm">
                  Separation fee: <span className="font-semibold">{formatMoney(fee)}</span>
                </p>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="separation_fee_waived" checked={waived} onChange={(ev) => setWaived(ev.target.checked)} className="size-4 accent-[var(--brand)]" />
                  Waive the fee on this lot
                </label>
              </div>
            </div>
          )}
        </fieldset>
      )}

      <Field label="Notes" error={e.notes?.[0]}>
        <textarea name="notes" rows={2} defaultValue={lot?.notes ?? ""} className={inputClass} />
      </Field>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : lot ? "Save changes" : "Record lot"}
        </Button>
        <LinkButton href={lot ? `/lots/${lot.id}` : "/lots"} variant="secondary">
          Cancel
        </LinkButton>
        {state.error && (
          <p role="alert" className="text-sm text-danger">
            {state.error}
          </p>
        )}
      </div>
    </form>
  );
}
