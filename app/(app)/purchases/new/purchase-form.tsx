"use client";

import Link from "next/link";
import { useState } from "react";
import { Banknote, MapPin } from "lucide-react";
import { Button, Field, FormSection, LinkButton, inputClass } from "@/components/ui";
import { useFormAction } from "@/components/use-form-action";
import { formatMoney, tonnesNumber } from "@/lib/utils";
import { hints, patterns } from "@/lib/validation";
import { savePurchase } from "../actions";

type Option = { id: string; name: string };
const num = (v: string) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export function PurchaseForm({ suppliers, minerals, today }: { suppliers: Option[]; minerals: Option[]; today: string }) {
  const { state, pending, onSubmit } = useFormAction(savePurchase);
  const e = state.fieldErrors ?? {};
  const [mineral, setMineral] = useState("");
  const [qty, setQty] = useState("");
  const [price, setPrice] = useState("");
  const [transport, setTransport] = useState("");
  const [other, setOther] = useState("");

  const total = num(price) + num(transport) + num(other);
  const perKg = num(qty) > 0 ? total / num(qty) : 0;

  return (
    <form onSubmit={onSubmit} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-6">
        <FormSection icon={MapPin} tone="slate" title="Where it came from">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Supplier" error={e.supplier_id?.[0]} hint="Contacts with the Supplier role. Optional.">
              <select name="supplier_id" defaultValue="" className={inputClass}>
                <option value="">No supplier recorded</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Site or location" error={e.site_location?.[0]}>
              <input name="site_location" maxLength={160} placeholder="e.g. Jos, Plateau" className={inputClass} />
            </Field>
            {suppliers.length === 0 && (
              <p className="text-sm text-muted sm:col-span-2">
                To pick a supplier here,{" "}
                <Link href="/parties/new" className="font-medium text-brand underline">
                  add a contact
                </Link>{" "}
                with the Supplier role.
              </p>
            )}
            <Field label="Date bought" required error={e.purchase_date?.[0]}>
              <input name="purchase_date" type="date" required max={today} defaultValue={today} className={inputClass} />
            </Field>
            <Field label="What was bought" required error={e.mineral_id?.[0]}>
              <select name="mineral_id" required value={mineral} onChange={(ev) => setMineral(ev.target.value)} className={inputClass}>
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
              <Field label="Name of the ore" required error={e.mineral_other?.[0]} hint="It is added to the list for next time." wide>
                <input name="mineral_other" required autoFocus maxLength={60} pattern={patterns.name} title={hints.name} className={inputClass} />
              </Field>
            )}
          </div>
        </FormSection>

        <FormSection icon={Banknote} tone="copper" title="What it cost">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Quantity (kg)" required error={e.quantity_kg?.[0]} hint="As agreed with the seller. The shed scale gives the true weight at weigh-in.">
              <input name="quantity_kg" type="number" inputMode="decimal" step="0.001" min="0.001" required value={qty} onChange={(ev) => setQty(ev.target.value)} className={inputClass} />
            </Field>
            <Field label="Price paid for the ore (₦)" required error={e.purchase_amount?.[0]}>
              <input name="purchase_amount" type="number" inputMode="decimal" step="0.01" min="0" required value={price} onChange={(ev) => setPrice(ev.target.value)} className={inputClass} />
            </Field>
            <Field label="Transport (₦)" error={e.transport_cost?.[0]}>
              <input name="transport_cost" type="number" inputMode="decimal" step="0.01" min="0" value={transport} onChange={(ev) => setTransport(ev.target.value)} className={inputClass} />
            </Field>
            <Field label="Other costs (₦)" error={e.other_costs?.[0]} hint="Loading, levies, agents.">
              <input name="other_costs" type="number" inputMode="decimal" step="0.01" min="0" value={other} onChange={(ev) => setOther(ev.target.value)} className={inputClass} />
            </Field>
            <Field label="Notes" error={e.notes?.[0]} wide>
              <textarea name="notes" rows={2} maxLength={1000} className={inputClass} />
            </Field>
          </div>
        </FormSection>
      </div>

      <aside className="lg:sticky lg:top-20">
        <div className="overflow-hidden rounded-2xl bg-side text-side-ink shadow-card">
          <div className="px-5 pb-5 pt-4">
            <p className="text-sm text-side-muted">Total cost</p>
            <p className="font-display tabular mt-1 text-4xl font-semibold leading-none text-white" aria-live="polite">
              {formatMoney(total)}
            </p>
          </div>
          <dl className="divide-y divide-white/10 border-t border-white/10 text-sm">
            <div className="flex justify-between gap-3 px-5 py-3">
              <dt className="text-side-muted">Quantity</dt>
              <dd className="tabular font-medium text-white">{tonnesNumber(num(qty))} tonnes</dd>
            </div>
            <div className="flex justify-between gap-3 px-5 py-3">
              <dt className="text-side-muted">Landed cost per kg</dt>
              <dd className="tabular font-medium text-highlight">{formatMoney(perKg)}</dd>
            </div>
          </dl>
        </div>
        <div className="mt-4 flex flex-col gap-2">
          <Button type="submit" disabled={pending} className="w-full py-3 text-[15px]">
            {pending ? "Saving…" : "Record purchase"}
          </Button>
          <LinkButton href="/purchases" variant="secondary" className="w-full">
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
