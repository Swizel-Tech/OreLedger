"use client";

import { useRef, useState, useTransition } from "react";
import { Building2, Trash2 } from "lucide-react";
import { MoneyInput } from "@/components/money-input";
import { Button, Field, FormSection, inputClass } from "@/components/ui";
import { useFormAction } from "@/components/use-form-action";
import { saveCapital, setCountingFrom, voidCapital } from "./actions";
import { DateInput } from "@/components/date-input";

const kinds = ["Land", "Machines and equipment", "Building and shed work", "Generator and power", "Vehicles", "Installation and setup"];

export function CapitalForm({ today }: { today: string }) {
  const ref = useRef<HTMLFormElement>(null);
  const [kind, setKind] = useState("");
  const { state, pending, onSubmit } = useFormAction(saveCapital, () => {
    ref.current?.reset();
    setKind("");
  });
  const e = state.fieldErrors ?? {};
  return (
    <form ref={ref} onSubmit={onSubmit}>
      <FormSection
        icon={Building2}
        tone="brand"
        title="Add capital spending"
        description="Setup and big one-off spending: land, machines, building work. Day-to-day costs go under Expenses."
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="What it was for" required error={kind === "other" ? undefined : e.description?.[0]}>
            <select name="description" required value={kind} onChange={(ev) => setKind(ev.target.value)} className={inputClass}>
              <option value="">Choose…</option>
              {kinds.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
              <option value="other">Other (type it)</option>
            </select>
          </Field>
          {kind === "other" && (
            <Field label="Other" required error={e.description?.[0]}>
              <input name="description_other" required minLength={2} maxLength={160} autoFocus className={inputClass} />
            </Field>
          )}
          <Field label="Amount (₦)" required error={e.amount?.[0]}>
            <MoneyInput name="amount" required className={inputClass} />
          </Field>
          <Field label="Date paid" required error={e.spent_on?.[0]}>
            <DateInput name="spent_on" required max={today} defaultValue={today} className={inputClass} />
          </Field>
          <Field label="Notes" error={e.notes?.[0]} wide>
            <input name="notes" maxLength={300} placeholder="e.g. Second jig from Kaduna" className={inputClass} />
          </Field>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Add to capital"}
          </Button>
          {state.ok && !pending && <p className="text-sm text-ok">Added.</p>}
          {state.error && (
            <p role="alert" className="text-sm text-danger">
              {state.error}
            </p>
          )}
        </div>
      </FormSection>
    </form>
  );
}

export function CountingFromForm({ value, today }: { value: string | null; today: string }) {
  const { state, pending, onSubmit } = useFormAction(setCountingFrom);
  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-start gap-3">
      <Field label="Count money in and out from" hint="Leave empty to count from the first record.">
        <DateInput name="payback_from" max={today} defaultValue={value ?? ""} className={inputClass} />
      </Field>
      <Button type="submit" variant="secondary" small disabled={pending} className="mt-8">
        {pending ? "Saving…" : "Save date"}
      </Button>
      {state.error && (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      )}
    </form>
  );
}

/** Removing capital changes the whole payback picture, so it asks first. */
export function RemoveCapital({ id, label }: { id: string; label: string }) {
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();
  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        title="Remove (entered in error)"
        className="grid size-8 place-items-center rounded-lg text-muted transition hover:bg-danger/10 hover:text-danger"
      >
        <Trash2 className="size-4" aria-hidden="true" />
        <span className="sr-only">Remove {label}</span>
      </button>
    );
  }
  return (
    <span className="flex items-center gap-2">
      <Button type="button" variant="danger" small disabled={pending} onClick={() => start(() => voidCapital(id))}>
        {pending ? "Removing…" : "Remove"}
      </Button>
      <Button type="button" variant="secondary" small disabled={pending} onClick={() => setAsking(false)}>
        Keep
      </Button>
    </span>
  );
}
