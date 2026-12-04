"use client";

import { useRef, useState } from "react";
import { useFormAction } from "@/components/use-form-action";
import { Button, Field, inputClass } from "@/components/ui";
import { addAdjustment } from "./actions";

export function AdjustForm({ minerals, today }: { minerals: { id: string; name: string; on_hand_kg: number }[]; today: string }) {
  const [mineralId, setMineralId] = useState("");
  const [direction, setDirection] = useState("add");
  const [weight, setWeight] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const { state, pending, onSubmit } = useFormAction(addAdjustment, () => {
    formRef.current?.reset();
    setMineralId("");
    setDirection("add");
    setWeight("");
  });
  const onHand = minerals.find((m) => m.id === mineralId)?.on_hand_kg ?? 0;
  const removing = direction === "remove";
  const tooMuch = removing && mineralId !== "" && Number(weight) > onHand + 0.0005;
  const e = state.fieldErrors ?? {};

  return (
    <form ref={formRef} onSubmit={onSubmit} className="grid gap-4 p-5 sm:grid-cols-2">
      <Field label="Mineral" error={e.mineral_id?.[0]} hint={mineralId ? `${onHand.toLocaleString("en-NG")} kg in stock` : undefined}>
        <select name="mineral_id" required value={mineralId} onChange={(ev) => setMineralId(ev.target.value)} className={inputClass}>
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
        <select name="direction" value={direction} onChange={(ev) => setDirection(ev.target.value)} className={inputClass}>
          <option value="add">Add to stock</option>
          <option value="remove">Remove from stock</option>
        </select>
      </Field>
      <Field
        label="Weight (kg)"
        error={e.weight_kg?.[0] ?? (tooMuch ? (onHand <= 0 ? "There is none in stock to remove" : `Only ${onHand.toLocaleString("en-NG")} kg is in stock`) : undefined)}
      >
        <input
          name="weight_kg"
          type="number"
          inputMode="decimal"
          step="0.001"
          min="0.001"
          max={removing && mineralId ? Math.max(onHand, 0) : undefined}
          required
          value={weight}
          onChange={(ev) => setWeight(ev.target.value)}
          className={inputClass}
        />
      </Field>
      <Field label="Reason" error={e.reason?.[0]} hint="e.g. opening stock, recount, spillage." wide>
        <input name="reason" required className={inputClass} />
      </Field>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={pending || tooMuch}>
          {pending ? "Saving…" : "Record adjustment"}
        </Button>
        <p role="status" className={state.error ? "text-sm text-danger" : "text-sm text-ok"}>
          {state.error && !state.fieldErrors ? state.error : state.ok ? "Recorded." : ""}
        </p>
      </div>
    </form>
  );
}
