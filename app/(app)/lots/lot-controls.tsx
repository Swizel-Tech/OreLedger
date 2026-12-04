"use client";

import { useActionState, useRef, useState } from "react";
import { useFormAction } from "@/components/use-form-action";
import { Button, Field, inputClass } from "@/components/ui";
import type { FormState, LotSettlement, LotStatus, OutputDestination } from "@/lib/types";
import { hints, patterns } from "@/lib/validation";
import { addOutput, setLotStatus, voidLot } from "./actions";

type Step = { to: LotStatus; label: string; variant: "primary" | "ok" | "secondary" };

function stepsFor(status: LotStatus, settlement: LotSettlement | null): Step[] {
  if (settlement === "raw_buyout") {
    if (status === "received") return [{ to: "settled", label: "Mark settled", variant: "ok" }];
    if (status === "settled") return [{ to: "closed", label: "Close lot", variant: "secondary" }];
    return [];
  }
  switch (status) {
    case "received":
      return [{ to: "processing", label: "Start separation", variant: "primary" }];
    case "processing":
      return [{ to: "separated", label: "Mark separated", variant: "primary" }];
    case "separated":
      return [{ to: "settled", label: "Mark settled", variant: "ok" }];
    case "settled":
      return [{ to: "closed", label: "Close lot", variant: "secondary" }];
    default:
      return [];
  }
}

function StepButton({ lotId, step }: { lotId: string; step: Step }) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    setLotStatus.bind(null, lotId, step.to),
    {},
  );
  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <Button type="submit" variant={step.variant} disabled={pending}>
        {pending ? "Saving…" : step.label}
      </Button>
      {state.error && (
        <p role="alert" className="max-w-xs text-right text-xs text-danger">
          {state.error}
        </p>
      )}
    </form>
  );
}

export function StatusActions({ lotId, status, settlement }: { lotId: string; status: LotStatus; settlement: LotSettlement | null }) {
  return (
    <>
      {stepsFor(status, settlement).map((s) => (
        <StepButton key={s.to} lotId={lotId} step={s} />
      ))}
    </>
  );
}

export function VoidLot({ lotId }: { lotId: string }) {
  const [open, setOpen] = useState(false);
  const { state, pending, onSubmit } = useFormAction(voidLot.bind(null, lotId));

  if (!open) {
    return (
      <Button type="button" variant="danger" small onClick={() => setOpen(true)}>
        Void this lot
      </Button>
    );
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
      <label className="flex-1 text-sm font-medium">
        Reason for voiding
        <input name="reason" required minLength={3} className={inputClass} placeholder="e.g. entered twice" />
      </label>
      <Button type="submit" variant="danger" disabled={pending}>
        {pending ? "Voiding…" : "Confirm void"}
      </Button>
      <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
        Cancel
      </Button>
      {state.error && (
        <p role="alert" className="w-full text-sm text-danger">
          {state.error}
        </p>
      )}
    </form>
  );
}

type MineralOption = { id: string; name: string; is_waste: boolean };

export function OutputForm({
  lotId,
  settlement,
  minerals,
}: {
  lotId: string;
  settlement: LotSettlement | null;
  minerals: MineralOption[];
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [mineralId, setMineralId] = useState("");
  const { state, pending, onSubmit } = useFormAction(addOutput.bind(null, lotId), () => {
    formRef.current?.reset();
    setMineralId("");
  });
  const e = state.fieldErrors ?? {};

  const isWaste = minerals.find((m) => m.id === mineralId)?.is_waste ?? false;
  const destination: OutputDestination = isWaste
    ? "discarded"
    : settlement === "company_buyout" || settlement === "company_own"
      ? "company_stock"
      : "returned_to_customer";
  const showPrice = settlement === "company_buyout" && !isWaste;

  return (
    <form ref={formRef} onSubmit={onSubmit} className="grid items-start gap-4 border-t border-line bg-surface-2 p-5 sm:grid-cols-4">
      <input type="hidden" name="destination" value={destination} />
      <Field label="Mineral out" error={e.mineral_id?.[0]}>
        <select name="mineral_id" required value={mineralId} onChange={(ev) => setMineralId(ev.target.value)} className={inputClass}>
          <option value="">Choose…</option>
          {minerals.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
          <option value="other">Other (type the name)</option>
        </select>
        {mineralId === "other" && (
          <input
            name="mineral_other"
            required
            autoFocus
            maxLength={60}
            pattern={patterns.name}
            title={hints.name}
            placeholder="Name of the mineral"
            aria-label="Name of the mineral"
            className={inputClass}
          />
        )}
        {e.mineral_other?.[0] && <span className="mt-1.5 block text-xs font-normal text-danger">{e.mineral_other[0]}</span>}
      </Field>
      <Field label="Weight (kg)" error={e.weight_kg?.[0]}>
        <input name="weight_kg" type="number" inputMode="decimal" step="0.001" min="0.001" required className={inputClass} />
      </Field>
      {showPrice ? (
        <Field label="Buy price (₦ per kg)" error={e.buy_price_per_kg?.[0]} hint="Can be added later.">
          <input name="buy_price_per_kg" type="number" step="0.01" min="0" className={inputClass} />
        </Field>
      ) : (
        <Field label="Note">
          <input name="notes" className={inputClass} />
        </Field>
      )}
      <div className="flex flex-col sm:pt-[1.625rem]">
        <Button type="submit" disabled={pending}>
          {pending ? "Adding…" : "Add output"}
        </Button>
      </div>
      {state.error && !state.fieldErrors && (
        <p role="alert" className="text-sm text-danger sm:col-span-4">
          {state.error}
        </p>
      )}
    </form>
  );
}
