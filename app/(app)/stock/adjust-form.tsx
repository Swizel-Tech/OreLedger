"use client";

import { useRef, useState } from "react";
import { useFormAction } from "@/components/use-form-action";
import { MoneyInput } from "@/components/money-input";
import { Button, Field, inputClass } from "@/components/ui";
import { addAdjustment } from "./actions";
import { DateInput } from "@/components/date-input";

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
  }, (fd) => ({
    title: fd.get("direction") === "remove" ? "Take this out of stock?" : "Add this to stock?",
    body: "Wendish stock changes straight away. Use this only after a recount or spillage.",
    details: [
      { label: "Mineral", value: minerals.find((m) => m.id === fd.get("mineral_id"))?.name ?? "" },
      { label: "Weight", value: `${Number(String(fd.get("weight_kg") ?? "").replace(/,/g, "") || 0).toLocaleString("en-NG")} kg` },
    ],
    yes: "Yes, adjust stock",
    tone: fd.get("direction") === "remove" ? "danger" : "brand",
  }));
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
        <DateInput name="adj_date" required defaultValue={today} className={inputClass} />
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
        <MoneyInput name="weight_kg" decimals={3} required value={weight} onValueChange={setWeight} className={inputClass} />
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
