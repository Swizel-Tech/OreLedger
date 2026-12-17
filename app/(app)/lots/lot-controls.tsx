"use client";

import { useActionState, useRef, useState } from "react";
import { useFormAction } from "@/components/use-form-action";
import { MoneyInput } from "@/components/money-input";
import { Button, Field, inputClass } from "@/components/ui";
import type { FormState, LotSettlement, LotStatus, OutputDestination } from "@/lib/types";
import { hints, patterns } from "@/lib/validation";
import { addLotCosts, addOutput, setCollected, setLotStatus, setSettlement, voidLot } from "./actions";
import { useConfirmSubmit } from "@/components/confirm";

type Step = { to: LotStatus; label: string; variant: "primary" | "ok" | "secondary" };

function stepsFor(status: LotStatus, settlement: LotSettlement | null): Step[] {
  if (settlement === "raw_buyout") {
    if (status === "received") return [{ to: "settled", label: "Mark settled", variant: "ok" }];
    if (status === "settled") return [{ to: "closed", label: "Close", variant: "secondary" }];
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
      return [{ to: "closed", label: "Close", variant: "secondary" }];
    default:
      return [];
  }
}

/** For Wendish goods: how much of the delivery is going into separation. */
export type SeparationInput = { netKg: number; suggestedKg: number };

function StepButton({ lotId, step, input }: { lotId: string; step: Step; input?: SeparationInput }) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    setLotStatus.bind(null, lotId, step.to),
    {},
  );
  const [kg, setKg] = useState(input ? String(input.suggestedKg) : "");
  const left = input ? input.netKg - (Number(kg) || 0) : 0;
  const stepText: Partial<Record<LotStatus, { title: string; body: string }>> = {
    processing: { title: "Start separation?", body: "The goods move into separation. Check the weight going in is right." },
    separated: { title: "Mark as separated?", body: "Do this once every mineral and the waste have been weighed and entered." },
    settled: { title: "Mark as settled?", body: "This closes the money side of the delivery and raises what is due." },
    closed: { title: "Close this delivery?", body: "Nothing more can be added to it after closing." },
  };
  const confirmStep = useConfirmSubmit({ title: stepText[step.to]?.title ?? `${step.label}?`, body: stepText[step.to]?.body, yes: `Yes, ${step.label.toLowerCase()}` });
  return (
    <form action={action} onSubmit={confirmStep} className="flex flex-col items-end gap-1">
      {input && step.to === "processing" && (
        <label className="flex flex-col items-end gap-1 text-right text-xs font-medium text-muted">
          Going into separation (kg)
          <MoneyInput name="separation_input_kg" decimals={3} value={kg} onValueChange={setKg} className={`${inputClass} w-44 text-right`} />
          <span className="font-normal">
            {left > 0.0005 && left < input.netKg
              ? `${left.toLocaleString("en-NG", { maximumFractionDigits: 3 })} kg stays as raw stock`
              : "Change this if some was sold or kept raw"}
          </span>
        </label>
      )}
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

export function StatusActions({ lotId, status, settlement, input }: { lotId: string; status: LotStatus; settlement: LotSettlement | null; input?: SeparationInput }) {
  return (
    <>
      {stepsFor(status, settlement).map((s) => (
        <StepButton key={s.to} lotId={lotId} step={s} input={input} />
      ))}
    </>
  );
}

export function VoidLot({ lotId, what = "delivery" }: { lotId: string; what?: string }) {
  const [open, setOpen] = useState(false);
  const { state, pending, onSubmit } = useFormAction(voidLot.bind(null, lotId), undefined, {
    title: `Void this ${what}?`,
    body: "It is taken out of stock, reports and totals. This is hard to undo.",
    yes: "Yes, void it",
    no: "Keep it",
    tone: "danger",
  });

  if (!open) {
    return (
      <Button type="button" variant="danger" small onClick={() => setOpen(true)}>
        Void this {what}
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
  const [buying, setBuying] = useState(true);
  const { state, pending, onSubmit } = useFormAction(addOutput.bind(null, lotId), () => {
    formRef.current?.reset();
    setMineralId("");
  });
  const e = state.fieldErrors ?? {};

  const isWaste = minerals.find((m) => m.id === mineralId)?.is_waste ?? false;
  // On a "Wendish buys" delivery, each mineral is either bought (into stock) or handed back.
  const canChoose = settlement === "company_buyout" && !isWaste;
  const destination: OutputDestination = isWaste
    ? "discarded"
    : settlement === "company_own" || (settlement === "company_buyout" && buying)
      ? "company_stock"
      : "returned_to_customer";
  const showPrice = canChoose && buying;

  return (
    <form ref={formRef} onSubmit={onSubmit} className="grid items-start gap-4 border-t border-line bg-surface-2 p-5 sm:grid-cols-2 lg:grid-cols-5">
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
        <MoneyInput decimals={3} name="weight_kg" required className={inputClass} />
      </Field>
      {canChoose && (
        <Field label="Goes to">
          <select value={buying ? "buy" : "return"} onChange={(ev) => setBuying(ev.target.value === "buy")} className={inputClass}>
            <option value="buy">Wendish buys it</option>
            <option value="return">Back to the customer</option>
          </select>
        </Field>
      )}
      {showPrice ? (
        <Field label="Buy price (₦ per kg)" error={e.buy_price_per_kg?.[0]} hint="Can be added later.">
          <MoneyInput name="buy_price_per_kg" className={inputClass} />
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
        <p role="alert" className="text-sm text-danger sm:col-span-2 lg:col-span-5">
          {state.error}
        </p>
      )}
    </form>
  );
}


/** For a delivery recorded as "decide later": choose how it settles, right on its page. */
export function SettlementChooser({ lotId }: { lotId: string }) {
  const [choice, setChoice] = useState("");
  const { state, pending, onSubmit } = useFormAction(setSettlement.bind(null, lotId), undefined, (fd) => ({
    title: fd.get("settlement") === "company_buyout" ? "Wendish buys the minerals?" : "Customer pays the separation fee?",
    body: "This decides how the delivery is settled and what is invoiced. It can't be switched once money is recorded.",
    yes: "Yes, save this choice",
  }));
  const options = [
    ["separation_fee", "Customer pays the separation fee", "They collect everything that was separated."],
    ["company_buyout", "Wendish buys some or all of the minerals", "You pick which ones. The fee is taken off what Wendish pays."],
  ] as const;
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2">
      <p className="text-sm font-semibold text-warn">Not decided yet. Choose how it settles:</p>
      {options.map(([value, label, hint]) => (
        <label key={value} className={`flex cursor-pointer gap-3 rounded-xl border-2 px-3.5 py-2.5 transition ${choice === value ? "border-brand bg-brand/5" : "border-line hover:border-brand/40"}`}>
          <input type="radio" name="settlement" value={value} checked={choice === value} onChange={() => setChoice(value)} className="mt-1 size-4 accent-[var(--brand)]" />
          <span>
            <span className="block text-sm font-semibold">{label}</span>
            <span className="block text-xs text-muted">{hint}</span>
          </span>
        </label>
      ))}
      <div className="mt-1 flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending || !choice}>
          {pending ? "Saving…" : "Save choice"}
        </Button>
        {state.error && (
          <p role="alert" className="text-xs text-danger">
            {state.error}
          </p>
        )}
      </div>
    </form>
  );
}

const usualCosts = ["Transport", "Loading and offloading", "Road fees", "Revenue, King and Civil Defence levies"];

/** Costs on one delivery. Fill any of the usual ones, add others by name, save them together. */
export function CostsForm({ lotId }: { lotId: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [extra, setExtra] = useState([0]);
  const [round, setRound] = useState(0); // remounts the amount fields after a save, clearing them
  const { state, pending, onSubmit } = useFormAction(addLotCosts.bind(null, lotId), () => {
    formRef.current?.reset();
    setExtra([0]);
    setRound((n) => n + 1);
  });
  return (
    <form ref={formRef} key={round} onSubmit={onSubmit} className="border-t border-line bg-surface-2 p-5">
      <p className="text-sm font-semibold">Add costs</p>
      <p className="text-xs text-muted">Fill in only the ones that apply. They count as expenses.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {usualCosts.map((name) => (
          <label key={name} className="text-sm font-medium">
            {name} (₦)
            <input type="hidden" name="cost_name" value={name} />
            <MoneyInput name="cost_amount" className={inputClass} />
          </label>
        ))}
        {extra.map((key) => (
          <div key={key} className="grid grid-cols-2 gap-2 sm:col-span-2">
            <label className="text-sm font-medium">
              Other cost
              <input name="cost_name" maxLength={80} placeholder="e.g. Security escort" className={inputClass} />
            </label>
            <label className="text-sm font-medium">
              Amount (₦)
              <MoneyInput name="cost_amount" className={inputClass} />
            </label>
          </div>
        ))}
        <label className="text-sm font-medium sm:col-span-2">
          Paid to (optional)
          <input name="paid_to" maxLength={160} className={inputClass} />
        </label>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button type="submit" variant="ok" disabled={pending}>
          {pending ? "Saving…" : "Save costs"}
        </Button>
        <Button type="button" variant="secondary" onClick={() => setExtra([...extra, extra.length])}>
          Add another line
        </Button>
        <p role="status" className={`text-sm ${state.error ? "text-danger" : "text-ok"}`}>
          {state.error ?? (state.ok ? "Saved." : "")}
        </p>
      </div>
    </form>
  );
}

/** For a customer's goods: record that they took them away, or undo it. */
export function CollectedControl({ lotId, collected }: { lotId: string; collected: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(setCollected.bind(null, lotId, !collected), {});
  const confirmCollected = useConfirmSubmit(
    collected
      ? { title: "Put the goods back in the shed?", body: "They will show as still held for the customer.", yes: "Yes, they are still here" }
      : { title: "Mark the goods as collected?", body: "They leave customer stock. Do this only when the goods have actually left the shed.", yes: "Yes, collected" },
  );
  return (
    <form action={action} onSubmit={confirmCollected} className="flex flex-wrap items-end gap-3">
      {!collected && (
        <label className="min-w-0 flex-1 text-sm font-medium">
          Collected by
          <input name="note" maxLength={200} placeholder="Optional: who took the goods, truck plate" className={inputClass} />
        </label>
      )}
      <Button type="submit" variant={collected ? "secondary" : "primary"} disabled={pending}>
        {pending ? "Saving…" : collected ? "Undo: goods are still here" : "Mark as collected"}
      </Button>
      {state.error && (
        <p role="alert" className="w-full text-sm text-danger">
          {state.error}
        </p>
      )}
    </form>
  );
}
