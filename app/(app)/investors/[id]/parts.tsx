"use client";

import { useRef } from "react";
import { MoneyInput } from "@/components/money-input";
import { Button, Field, inputClass } from "@/components/ui";
import { useFormAction } from "@/components/use-form-action";
import { addPayout } from "../actions";
import { DateInput } from "@/components/date-input";

/** Enter a payout by hand: the profit share once it is known, or an extra payment. */
export function PayoutForm({ investmentId, today }: { investmentId: string; today: string }) {
  const ref = useRef<HTMLFormElement>(null);
  const { state, pending, onSubmit } = useFormAction(addPayout.bind(null, investmentId), () => ref.current?.reset(), (fd) => ({
    title: "Add this payout?",
    body: "It is added to what the investor is owed.",
    details: [{ label: "Amount", value: `₦${Number(fd.get("amount_due") || 0).toLocaleString("en-NG", { maximumFractionDigits: 2 })}` }],
    yes: "Yes, add it",
  }));
  const e = state.fieldErrors ?? {};
  return (
    <form ref={ref} onSubmit={onSubmit} className="grid gap-4 p-5 sm:grid-cols-2">
      <Field label="Amount (₦)" required error={e.amount_due?.[0]} wide>
        <MoneyInput name="amount_due" required className={inputClass} />
      </Field>
      <Field label="Covers from" required error={e.period_start?.[0]}>
        <DateInput name="period_start" required defaultValue={today} className={inputClass} />
      </Field>
      <Field label="Covers to" required error={e.period_end?.[0]}>
        <DateInput name="period_end" required defaultValue={today} className={inputClass} />
      </Field>
      <Field label="Due on" required error={e.due_date?.[0]}>
        <DateInput name="due_date" required defaultValue={today} className={inputClass} />
      </Field>
      <Field label="Note" error={e.notes?.[0]} hint="e.g. 30% of the profit on GDS-2026-0004">
        <input name="notes" maxLength={300} className={inputClass} />
      </Field>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Saving…" : "Add payout"}
        </Button>
        <p role="status" className={state.error ? "text-sm text-danger" : "text-sm text-ok"}>
          {state.error && !Object.keys(e).length ? state.error : state.ok ? "Added to the list." : ""}
        </p>
      </div>
    </form>
  );
}
