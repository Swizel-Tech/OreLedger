"use client";

import { useState } from "react";
import { FileText, ListPlus, Plus, Trash2 } from "lucide-react";
import { ContactPicker, type ContactOption } from "@/components/contact-picker";
import { MoneyInput } from "@/components/money-input";
import { Button, Field, FormSection, LinkButton, inputClass } from "@/components/ui";
import { useFormAction } from "@/components/use-form-action";
import { cn, formatMoney } from "@/lib/utils";
import { hints, patterns } from "@/lib/validation";
import { saveCustomInvoice } from "../actions";
import { DateInput } from "@/components/date-input";

type Line = { key: number; description: string; quantity: string; unit: string; unit_price: string };

const blank = (key: number): Line => ({ key, description: "", quantity: "1", unit: "", unit_price: "" });
const amount = (l: Line) => Math.round((Number(l.quantity) || 0) * (Number(l.unit_price) || 0) * 100) / 100;

export function CustomInvoiceForm({ contacts, staffNames, today }: { contacts: ContactOption[]; staffNames: string[]; today: string }) {
  const { state, pending, onSubmit } = useFormAction(saveCustomInvoice);
  const [lines, setLines] = useState<Line[]>([blank(1)]);
  const [nextKey, setNextKey] = useState(2);
  const [direction, setDirection] = useState<"in" | "out">("in");
  const [toKind, setToKind] = useState<"contact" | "staff" | "other">("contact");
  const e = state.fieldErrors ?? {};

  const set = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const total = lines.reduce((sum, l) => sum + amount(l), 0);
  const payload = JSON.stringify(lines.map(({ description, quantity, unit, unit_price }) => ({ description, quantity, unit, unit_price })));

  return (
    <form onSubmit={onSubmit} className="flex max-w-4xl flex-col gap-6">
      <input type="hidden" name="items" value={payload} />

      <FormSection icon={FileText} tone="slate" title="Who and when">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <p className="text-sm font-medium">Money direction</p>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
              {(
                [
                  ["in", "They pay Wendish", "An invoice. When they pay, they get a receipt."],
                  ["out", "Wendish pays them", "A payment request, such as cash given to staff to buy something. Paying it prints a voucher."],
                ] as const
              ).map(([value, title, hint]) => (
                <label key={value} className={cn("flex cursor-pointer gap-3 rounded-2xl border p-3.5 transition", direction === value ? "border-brand bg-brand/8" : "border-line")}>
                  <input type="radio" name="pays_out" value={value} checked={direction === value} onChange={() => setDirection(value)} className="mt-1 size-4 accent-[var(--brand)]" />
                  <span>
                    <span className="block text-sm font-semibold">{title}</span>
                    <span className="block text-xs text-muted">{hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="sm:col-span-2">
            <p className="text-sm font-medium">{direction === "in" ? "Invoice to" : "Pay to"}</p>
            <div role="radiogroup" aria-label="Who it is for" className="glass mt-1.5 inline-flex rounded-xl p-1">
              {(
                [
                  ["contact", "A contact"],
                  ["staff", "Staff"],
                  ["other", "Someone else"],
                ] as const
              ).map(([value, title]) => (
                <label key={value} className={cn("cursor-pointer rounded-lg px-3.5 py-1.5 text-sm font-medium transition", toKind === value ? "bg-brand text-brand-ink shadow-sm" : "text-muted hover:text-ink")}>
                  <input type="radio" name="to_kind" value={value} checked={toKind === value} onChange={() => setToKind(value)} className="sr-only" />
                  {title}
                </label>
              ))}
            </div>
          </div>

          {toKind === "contact" ? (
            <div className="sm:col-span-2">
              <ContactPicker
                name="party_id"
                label="Contact"
                role="other"
                newAs="contact"
                tagExisting={false}
                required
                contacts={contacts}
                error={e.party_id?.[0]}
                hint="Pick from your contacts, or type a new name and they are added when you save."
              />
            </div>
          ) : (
            <Field
              label={toKind === "staff" ? "Staff name" : "Name"}
              required
              error={e.to_name?.[0]}
              wide
              hint={toKind === "staff" ? "They are saved under Contacts as Staff, so the next one is quicker." : "A person or business that is not a regular contact. Saved under Contacts as Other."}
            >
              <input
                name="to_name"
                required
                minLength={2}
                maxLength={160}
                pattern={patterns.name}
                title={hints.name}
                list={toKind === "staff" ? "staff-names" : undefined}
                placeholder={toKind === "staff" ? "e.g. Ibrahim Sani" : "e.g. Walk-in buyer, Mr Bello"}
                className={inputClass}
              />
              <datalist id="staff-names">
                {staffNames.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </Field>
          )}
          <Field label="Invoice date" required error={e.issue_date?.[0]}>
            <DateInput name="issue_date" required defaultValue={today} className={inputClass} />
          </Field>
          <Field label="Due date" error={e.due_date?.[0]} hint="Leave empty for “on receipt”.">
            <DateInput name="due_date" min={today} className={inputClass} />
          </Field>
        </div>
      </FormSection>

      <FormSection icon={ListPlus} tone="brass" title="What it is for" description="One line per item or service.">
        <div className="flex flex-col gap-3">
          {lines.map((l, i) => (
            <div key={l.key} className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-[minmax(0,1fr)_6rem_6rem_9rem_auto] sm:items-end sm:border-0 sm:p-0">
              <Field label={i === 0 ? "Description" : "Description"}>
                <input required minLength={2} maxLength={200} value={l.description} onChange={(ev) => set(l.key, { description: ev.target.value })} placeholder={direction === "in" ? "e.g. Haulage, Jos to shed" : "e.g. Cash to buy diesel, 50 litres"} className={inputClass} />
              </Field>
              <Field label="Quantity">
                <MoneyInput decimals={3} required value={l.quantity} onValueChange={(v) => set(l.key, { quantity: v })} className={inputClass} />
              </Field>
              <Field label="Unit">
                <input maxLength={20} value={l.unit} onChange={(ev) => set(l.key, { unit: ev.target.value })} placeholder="trip" className={inputClass} />
              </Field>
              <Field label="Rate (₦)">
                <MoneyInput required value={l.unit_price} onValueChange={(v) => set(l.key, { unit_price: v })} className={inputClass} />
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
          {pending ? "Creating…" : direction === "in" ? "Create invoice" : "Create payment request"}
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
