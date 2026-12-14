"use client";

import { useRef, useState } from "react";
import { Receipt } from "lucide-react";
import { MoneyInput } from "@/components/money-input";
import { Button, Field, FormSection, inputClass } from "@/components/ui";
import { useFormAction } from "@/components/use-form-action";
import { saveExpense } from "./actions";
import { DateInput } from "@/components/date-input";

export const expenseCategories = ["Diesel and fuel", "Electricity", "Machine repairs and parts", "Transport and haulage", "Rent", "Security", "Bags and supplies", "Food and welfare", "Levies and permits", "Phone and internet"];

export function ExpenseForm({ today, lots }: { today: string; lots: { id: string; lot_no: string }[] }) {
  const ref = useRef<HTMLFormElement>(null);
  const [category, setCategory] = useState("");
  const { state, pending, onSubmit } = useFormAction(saveExpense, () => {
    ref.current?.reset();
    setCategory("");
  });
  const e = state.fieldErrors ?? {};
  return (
    <form ref={ref} onSubmit={onSubmit}>
      <FormSection icon={Receipt} tone="danger" title="Record an expense" description="A running cost of the shed. Salaries and daily labour have their own section.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Kind of expense" required error={category === "other" ? undefined : e.category?.[0]}>
            <select name="category" required value={category} onChange={(ev) => setCategory(ev.target.value)} className={inputClass}>
              <option value="">Choose…</option>
              {expenseCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
              <option value="other">Other (type it)</option>
            </select>
          </Field>
          {category === "other" && (
            <Field label="Other kind" required error={e.category?.[0]}>
              <input name="category_other" required minLength={2} maxLength={80} autoFocus className={inputClass} />
            </Field>
          )}
          <Field label="Amount (₦)" required error={e.amount?.[0]}>
            <MoneyInput name="amount" required className={inputClass} />
          </Field>
          <Field label="Date" required error={e.expense_date?.[0]}>
            <DateInput name="expense_date" required max={today} defaultValue={today} className={inputClass} />
          </Field>
          <Field label="Paid to" error={e.paid_to?.[0]}>
            <input name="paid_to" maxLength={160} placeholder="e.g. Total filling station" className={inputClass} />
          </Field>
          <Field label="How it was paid" required error={e.method?.[0]}>
            <select name="method" defaultValue="cash" className={inputClass}>
              <option value="cash">Cash</option>
              <option value="transfer">Bank transfer</option>
              <option value="pos">POS</option>
              <option value="cheque">Cheque</option>
              <option value="other">Other</option>
            </select>
          </Field>
          <Field label="Reference" error={e.reference?.[0]}>
            <input name="reference" maxLength={80} className={inputClass} />
          </Field>
          <Field label="Goods in (optional)" error={e.lot_id?.[0]} hint="Only if the cost was for one delivery.">
            <select name="lot_id" defaultValue="" className={inputClass}>
              <option value="">Not tied to a delivery</option>
              {lots.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.lot_no}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Details" error={e.description?.[0]} wide>
            <input name="description" maxLength={300} placeholder="e.g. 100 litres for the generator" className={inputClass} />
          </Field>
          <div className="flex items-end">
            <Button type="submit" variant="ok" disabled={pending}>
              {pending ? "Saving…" : "Save expense"}
            </Button>
          </div>
        </div>
        <p role="status" className={`mt-3 text-sm ${state.error ? "text-danger" : "text-ok"}`}>
          {state.error && !Object.keys(e).length ? state.error : state.ok ? "Saved." : ""}
        </p>
      </FormSection>
    </form>
  );
}
