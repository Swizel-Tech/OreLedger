"use client";

import Link from "next/link";
import { useState } from "react";
import { FileText, ListPlus, Plus, Trash2 } from "lucide-react";
import { Button, Field, FormSection, LinkButton, inputClass } from "@/components/ui";
import { useFormAction } from "@/components/use-form-action";
import { formatMoney } from "@/lib/utils";
import { saveCustomInvoice } from "../actions";

type Line = { key: number; description: string; quantity: string; unit: string; unit_price: string };

const blank = (key: number): Line => ({ key, description: "", quantity: "1", unit: "", unit_price: "" });
const amount = (l: Line) => Math.round((Number(l.quantity) || 0) * (Number(l.unit_price) || 0) * 100) / 100;

export function CustomInvoiceForm({ parties, today }: { parties: { id: string; name: string }[]; today: string }) {
  const { state, pending, onSubmit } = useFormAction(saveCustomInvoice);
  const [lines, setLines] = useState<Line[]>([blank(1)]);
  const [nextKey, setNextKey] = useState(2);
  const e = state.fieldErrors ?? {};

  const set = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const total = lines.reduce((sum, l) => sum + amount(l), 0);
  const payload = JSON.stringify(lines.map(({ description, quantity, unit, unit_price }) => ({ description, quantity, unit, unit_price })));

  return (
    <form onSubmit={onSubmit} className="flex max-w-4xl flex-col gap-6">
      <input type="hidden" name="items" value={payload} />

      <FormSection icon={FileText} tone="slate" title="Who and when">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Invoice to" required error={e.party_id?.[0]} wide>
            <select name="party_id" required defaultValue="" className={inputClass}>
              <option value="">Choose a contact…</option>
              {parties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          {parties.length === 0 && (
            <p className="text-sm text-warn sm:col-span-2">
              No contacts yet.{" "}
              <Link href="/parties/new" className="font-medium underline">
                Add one first
              </Link>
              .
            </p>
          )}
          <Field label="Invoice date" required error={e.issue_date?.[0]}>
            <input name="issue_date" type="date" required defaultValue={today} className={inputClass} />
          </Field>
          <Field label="Due date" error={e.due_date?.[0]} hint="Leave empty for “on receipt”.">
            <input name="due_date" type="date" min={today} className={inputClass} />
          </Field>
        </div>
      </FormSection>

      <FormSection icon={ListPlus} tone="brass" title="What it is for" description="One line per item or service.">
        <div className="flex flex-col gap-3">
          {lines.map((l, i) => (
            <div key={l.key} className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-[minmax(0,1fr)_6rem_6rem_9rem_auto] sm:items-end sm:border-0 sm:p-0">
              <Field label={i === 0 ? "Description" : "Description"}>
                <input required minLength={2} maxLength={200} value={l.description} onChange={(ev) => set(l.key, { description: ev.target.value })} placeholder="e.g. Haulage, Jos to shed" className={inputClass} />
              </Field>
              <Field label="Quantity">
                <input required type="number" inputMode="decimal" step="0.001" min="0.001" value={l.quantity} onChange={(ev) => set(l.key, { quantity: ev.target.value })} className={inputClass} />
              </Field>
              <Field label="Unit">
                <input maxLength={20} value={l.unit} onChange={(ev) => set(l.key, { unit: ev.target.value })} placeholder="trip" className={inputClass} />
              </Field>
              <Field label="Rate (₦)">
                <input required type="number" inputMode="decimal" step="0.01" min="0" value={l.unit_price} onChange={(ev) => set(l.key, { unit_price: ev.target.value })} className={inputClass} />
              </Field>
              <div className="flex items-center justify-between gap-3 sm:pb-1">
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
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
          <Button
            type="button"
            variant="secondary"
            small
            onClick={() => {
              setLines((ls) => [...ls, blank(nextKey)]);
              setNextKey((k) => k + 1);
            }}
          >
            <Plus className="size-4" aria-hidden="true" /> Add a line
          </Button>
          <p className="text-sm text-muted">
            Total <span className="font-display tabular ml-2 text-2xl font-semibold text-ink">{formatMoney(total)}</span>
          </p>
        </div>
      </FormSection>

      <Field label="Note on the invoice" error={e.notes?.[0]}>
        <textarea name="notes" rows={2} maxLength={500} className={inputClass} />
      </Field>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending || total <= 0}>
          {pending ? "Creating…" : "Create invoice"}
        </Button>
        <LinkButton href="/invoices" variant="secondary">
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
