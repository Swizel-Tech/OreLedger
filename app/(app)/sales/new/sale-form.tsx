"use client";

import { useState } from "react";
import { Boxes, Handshake, Plus, Trash2 } from "lucide-react";
import { ContactPicker, type ContactOption } from "@/components/contact-picker";
import { MoneyInput } from "@/components/money-input";
import { Button, Field, FormSection, LinkButton, inputClass } from "@/components/ui";
import { useFormAction } from "@/components/use-form-action";
import { formatKg, formatMoney, tonnesNumber } from "@/lib/utils";
import { saveSale } from "../actions";
import { DateInput } from "@/components/date-input";

type Stock = { mineral_id: string; name: string; on_hand_kg: number };
type Line = { key: number; mineral_id: string; weight_kg: string; price_per_kg: string };

const blank = (key: number): Line => ({ key, mineral_id: "", weight_kg: "", price_per_kg: "" });
const amount = (l: Line) => Math.round((Number(l.weight_kg) || 0) * (Number(l.price_per_kg) || 0) * 100) / 100;

export function SaleForm({ contacts, stock, today }: { contacts: ContactOption[]; stock: Stock[]; today: string }) {
  const [lines, setLines] = useState<Line[]>([blank(1)]);
  const { state, pending, onSubmit } = useFormAction(saveSale, undefined, (fd) => {
    const kg = lines.reduce((sum, l) => sum + (Number(l.weight_kg) || 0), 0);
    const value = lines.reduce((sum, l) => sum + amount(l), 0);
    const buyerName = String(fd.get("buyer_id_new") || "") || contacts.find((c) => c.id === fd.get("buyer_id"))?.name || "";
    return {
      title: "Record this sale?",
      body: "The minerals leave Wendish stock and an invoice is created for the buyer.",
      details: [
        { label: "Buyer", value: buyerName || "Not chosen" },
        { label: "Weight", value: formatKg(kg) },
        { label: "Total", value: formatMoney(value) },
      ],
      yes: "Yes, record the sale",
    };
  });
  const [nextKey, setNextKey] = useState(2);
  const e = state.fieldErrors ?? {};

  const set = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const wanted = (mineralId: string) => lines.filter((l) => l.mineral_id === mineralId).reduce((s, l) => s + (Number(l.weight_kg) || 0), 0);
  const over = (l: Line) => {
    const s = stock.find((x) => x.mineral_id === l.mineral_id);
    return s ? wanted(l.mineral_id) > s.on_hand_kg + 0.0005 : false;
  };
  const total = lines.reduce((sum, l) => sum + amount(l), 0);
  const totalKg = lines.reduce((sum, l) => sum + (Number(l.weight_kg) || 0), 0);
  const anyOver = lines.some(over);
  const payload = JSON.stringify(lines.map(({ mineral_id, weight_kg, price_per_kg }) => ({ mineral_id, weight_kg, price_per_kg })));

  if (stock.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-line bg-surface p-10 text-center">
        <p className="font-display text-xl font-semibold">Nothing in stock to sell</p>
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted">
          Wendish stock shows here once its goods are weighed in, or when it buys minerals from a customer.
        </p>
        <LinkButton href="/stock" variant="secondary" className="mt-5">
          Open stock
        </LinkButton>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <input type="hidden" name="items" value={payload} />

      <div className="flex min-w-0 flex-col gap-6">
        <FormSection icon={Handshake} tone="slate" title="Who is buying">
          <div className="grid gap-4 sm:grid-cols-2">
            <ContactPicker
              name="buyer_id"
              label="Buyer"
              role="buyer"
              required
              contacts={contacts}
              error={e.buyer_id?.[0]}
              hint="Pick from your contacts, or type a new name and they are added when you save."
            />
            <Field label="Date of sale" required error={e.sale_date?.[0]}>
              <DateInput name="sale_date" required max={today} defaultValue={today} className={inputClass} />
            </Field>
          </div>
        </FormSection>

        <FormSection icon={Boxes} tone="brass" title="What is being sold" description="Only minerals with stock on hand are listed.">
          <div className="flex flex-col gap-3">
            {lines.map((l, i) => {
              const s = stock.find((x) => x.mineral_id === l.mineral_id);
              return (
                <div key={l.key} className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-[minmax(0,1fr)_8rem_9rem_auto] sm:items-start sm:border-0 sm:p-0">
                  <Field label="Mineral" hint={s ? `${formatKg(s.on_hand_kg)} on hand` : undefined}>
                    <select required value={l.mineral_id} onChange={(ev) => set(l.key, { mineral_id: ev.target.value })} className={inputClass}>
                      <option value="">Choose…</option>
                      {stock.map((x) => (
                        <option key={x.mineral_id} value={x.mineral_id}>
                          {x.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Weight (kg)" error={over(l) ? "More than is in stock" : undefined}>
                    <MoneyInput decimals={3} required value={l.weight_kg} onValueChange={(v) => set(l.key, { weight_kg: v })} className={inputClass} />
                  </Field>
                  <Field label="Price (₦ per kg)">
                    <MoneyInput required value={l.price_per_kg} onValueChange={(v) => set(l.key, { price_per_kg: v })} className={inputClass} />
                  </Field>
                  <div className="flex items-center justify-between gap-3 sm:pt-8">
                    <span className="tabular text-sm font-semibold sm:w-32 sm:text-right">{formatMoney(amount(l))}</span>
                    <button
                      type="button"
                      onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((x) => x.key !== l.key) : ls))}
                      disabled={lines.length === 1}
                      aria-label={`Remove line ${i + 1}`}
                      className="grid size-9 place-items-center rounded-lg text-muted transition hover:bg-danger/10 hover:text-danger disabled:opacity-30"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-4 border-t border-line pt-4">
            <Button
              type="button"
              variant="secondary"
              small
              onClick={() => {
                setLines((ls) => [...ls, blank(nextKey)]);
                setNextKey((k) => k + 1);
              }}
            >
              <Plus className="size-4" aria-hidden="true" /> Add another mineral
            </Button>
          </div>
        </FormSection>

        <Field label="Note on the invoice" error={e.notes?.[0]}>
          <textarea name="notes" rows={2} maxLength={500} className={inputClass} />
        </Field>
      </div>

      <aside className="lg:sticky lg:top-20">
        <div className="overflow-hidden rounded-2xl bg-side text-side-ink shadow-card">
          <div className="px-5 pb-5 pt-4">
            <p className="text-sm text-side-muted">Sale value</p>
            <p className="font-display tabular mt-1 text-4xl font-semibold leading-none text-white" aria-live="polite">
              {formatMoney(total)}
            </p>
          </div>
          <dl className="border-t border-white/10 text-sm">
            <div className="flex justify-between gap-3 px-5 py-3">
              <dt className="text-side-muted">Leaving stock</dt>
              <dd className="tabular font-medium text-highlight">{tonnesNumber(totalKg)} tonnes</dd>
            </div>
          </dl>
        </div>
        <div className="mt-4 flex flex-col gap-2">
          <Button type="submit" disabled={pending || anyOver || total <= 0} className="w-full py-3 text-[15px]">
            {pending ? "Saving…" : "Record sale and create invoice"}
          </Button>
          <LinkButton href="/sales" variant="secondary" className="w-full">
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
