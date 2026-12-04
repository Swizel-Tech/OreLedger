"use client";

import { useRef } from "react";
import { useFormAction } from "@/components/use-form-action";
import { Button, Field, inputClass } from "@/components/ui";
import { addAdjustment } from "./actions";

export function AdjustForm({ minerals, today }: { minerals: { id: string; name: string }[]; today: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const { state, pending, onSubmit } = useFormAction(addAdjustment, () => formRef.current?.reset());
  const e = state.fieldErrors ?? {};

  return (
    <form ref={formRef} onSubmit={onSubmit} className="grid gap-4 p-5 sm:grid-cols-2">
      <Field label="Mineral" error={e.mineral_id?.[0]}>
        <select name="mineral_id" required defaultValue="" className={inputClass}>
          <option value="">Choose…</option>
          {minerals.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Date" error={e.adj_date?.[0]}>
        <input name="adj_date" type="date" required defaultValue={today} className={inputClass} />
      </Field>
      <Field label="Add or remove">
        <select name="direction" defaultValue="add" className={inputClass}>
          <option value="add">Add to stock</option>
          <option value="remove">Remove from stock</option>
        </select>
      </Field>
      <Field label="Weight (kg)" error={e.weight_kg?.[0]}>
        <input name="weight_kg" type="number" step="0.001" min="0" required className={inputClass} />
      </Field>
      <Field label="Reason" error={e.reason?.[0]} hint="e.g. opening stock, recount, spillage." wide>
        <input name="reason" required className={inputClass} />
      </Field>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Record adjustment"}
        </Button>
        <p role="status" className={state.error ? "text-sm text-danger" : "text-sm text-ok"}>
          {state.error && !state.fieldErrors ? state.error : state.ok ? "Recorded." : ""}
        </p>
      </div>
    </form>
  );
}
