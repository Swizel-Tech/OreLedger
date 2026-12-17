"use client";

import { useRef, useState } from "react";
import { MoneyInput } from "@/components/money-input";
import { Button, Field, inputClass } from "@/components/ui";
import { useFormAction } from "@/components/use-form-action";
import type { FormState } from "@/lib/types";
import { formatMoney } from "@/lib/utils";
import { DateInput } from "@/components/date-input";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

/** Records a payment against an invoice or a purchase. */
export function PaymentForm({
  action,
  balance,
  today,
  submitLabel,
}: {
  action: Action;
  balance: number;
  today: string;
  submitLabel: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [amount, setAmount] = useState("");
  const { state, pending, onSubmit } = useFormAction(
    action,
    () => {
      formRef.current?.reset();
      setAmount("");
    },
    (fd) => ({
      title: "Record this payment?",
      body: "A receipt is created and the balance goes down.",
      details: [
        { label: "Amount", value: formatMoney(Number(fd.get("amount") || 0)) },
        { label: "Paid by", value: ({ transfer: "Bank transfer", cash: "Cash", pos: "POS", cheque: "Cheque", other: "Other" } as Record<string, string>)[String(fd.get("method"))] ?? "" },
      ],
      yes: "Yes, record it",
    }),
  );
  const e = state.fieldErrors ?? {};
  // A problem with a field this form does not show must still be visible.
  const shown = ["amount", "payment_date", "method", "reference", "notes"];
  const hidden = Object.entries(e).find(([key, list]) => !shown.includes(key) && list?.length);
  const message = hidden ? `${hidden[0]}: ${hidden[1]?.[0]}` : state.error && !Object.keys(e).length ? state.error : "";
  const tooMuch = Number(amount) > balance + 0.004;

  return (
    <form ref={formRef} onSubmit={onSubmit} className="grid gap-4 p-5">
      <Field
        label="Amount (₦)"
        required
        error={e.amount?.[0] ?? (tooMuch ? `That is more than the ${formatMoney(balance)} outstanding` : undefined)}
      >
        <span className="relative block">
          <MoneyInput name="amount" required value={amount} onValueChange={setAmount} className={`${inputClass} pr-24`} />
          <button
            type="button"
            onClick={() => setAmount(String(Math.round(balance * 100) / 100))}
            className="absolute right-1.5 top-3 rounded-lg bg-brand/10 px-2.5 py-1.5 text-xs font-semibold text-brand hover:bg-brand/20"
          >
            Pay in full
          </button>
        </span>
      </Field>
      <Field label="Date" required error={e.payment_date?.[0]}>
        <DateInput name="payment_date" required max={today} defaultValue={today} className={inputClass} />
      </Field>
      <Field label="How it was paid" required error={e.method?.[0]}>
        <select name="method" required defaultValue="transfer" className={inputClass}>
          <option value="transfer">Bank transfer</option>
          <option value="cash">Cash</option>
          <option value="pos">POS</option>
          <option value="cheque">Cheque</option>
          <option value="other">Other</option>
        </select>
      </Field>
      <Field label="Reference" error={e.reference?.[0]} hint="Transfer reference or receipt number.">
        <input name="reference" maxLength={80} className={inputClass} />
      </Field>
      <Field label="Note" error={e.notes?.[0]}>
        <input name="notes" maxLength={300} className={inputClass} />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="ok" disabled={pending || tooMuch}>
          {pending ? "Saving…" : submitLabel}
        </Button>
        <p role="status" className={message ? "text-sm text-danger" : "text-sm text-ok"}>
          {message || (state.ok ? "Payment recorded. The receipt is in the list." : "")}
        </p>
      </div>
    </form>
  );
}

/** A "void this" button that asks for a reason before it acts. */
export function VoidWithReason({ action, label, placeholder }: { action: Action; label: string; placeholder?: string }) {
  const [open, setOpen] = useState(false);
  const { state, pending, onSubmit } = useFormAction(action, () => setOpen(false), {
    title: `${label}?`,
    body: "It is taken out of the totals and reports. This is hard to undo.",
    yes: "Yes, void it",
    no: "Keep it",
    tone: "danger",
  });

  if (!open) {
    return (
      <Button type="button" variant="danger" small onClick={() => setOpen(true)}>
        {label}
      </Button>
    );
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
      <label className="min-w-48 flex-1 text-sm font-medium">
        Reason
        <input name="reason" required minLength={3} autoFocus className={inputClass} placeholder={placeholder ?? "e.g. entered twice"} />
      </label>
      <Button type="submit" variant="danger" disabled={pending}>
        {pending ? "Voiding…" : "Confirm"}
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

/** A button that runs an action with no fields and shows any error under it. */
export function ActionButton({
  action,
  label,
  pendingLabel,
  variant = "primary",
}: {
  action: (prev: FormState) => Promise<FormState>;
  label: string;
  pendingLabel: string;
  variant?: "primary" | "secondary" | "ok";
}) {
  const { state, pending, onSubmit } = useFormAction((prev) => action(prev));
  return (
    <form onSubmit={onSubmit} className="flex flex-col items-end gap-1">
      <Button type="submit" variant={variant} disabled={pending}>
        {pending ? pendingLabel : label}
      </Button>
      {state.error && (
        <p role="alert" className="max-w-xs text-right text-xs text-danger">
          {state.error}
        </p>
      )}
    </form>
  );
}
