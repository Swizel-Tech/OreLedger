"use client";

import { useActionState } from "react";
import { cn } from "@/lib/utils";
import { saveSettings, type SettingsState } from "./actions";

export type SettingsValues = {
  business_name: string;
  legal_name: string | null;
  rc_number: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  bank_name: string | null;
  account_name: string | null;
  account_number: string | null;
  default_separation_rate_per_tonne: number;
  weight_tolerance_pct: number;
  invoice_footer: string | null;
};

type FieldProps = {
  name: keyof SettingsValues;
  label: string;
  hint?: string;
  type?: string;
  step?: string;
  wide?: boolean;
  multiline?: boolean;
  defaultValue: string | number | null;
  errors?: string[];
};

function Field({ name, label, hint, type = "text", step, wide, multiline, defaultValue, errors }: FieldProps) {
  const cls = cn(
    "mt-1.5 block w-full rounded-lg border bg-surface px-3 py-2 text-sm outline-none transition focus:ring-2 focus:ring-brand/20",
    errors?.length ? "border-danger" : "border-line focus:border-brand",
  );
  return (
    <label className={cn("text-sm font-medium", wide && "sm:col-span-2")}>
      {label}
      {multiline ? (
        <textarea name={name} rows={3} defaultValue={defaultValue ?? ""} className={cls} />
      ) : (
        <input name={name} type={type} step={step} defaultValue={defaultValue ?? ""} className={cls} />
      )}
      {errors?.length ? (
        <span className="mt-1 block text-xs font-normal text-danger">{errors[0]}</span>
      ) : hint ? (
        <span className="mt-1 block text-xs font-normal text-muted">{hint}</span>
      ) : null}
    </label>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="rounded-xl border border-line bg-surface p-5">
      <legend className="px-1 text-sm font-semibold">{title}</legend>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

export function SettingsForm({ initial }: { initial: SettingsValues }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(saveSettings, {});
  const e = state.fieldErrors ?? {};
  const f = (name: keyof SettingsValues) => ({ name, defaultValue: initial[name], errors: e[name] });

  return (
    <form action={action} className="flex flex-col gap-6">
      <Section title="Business details (shown on invoices)">
        <Field {...f("business_name")} label="Business name" hint="Trading name at the top of invoices." />
        <Field {...f("legal_name")} label="Registered name" />
        <Field {...f("rc_number")} label="RC number" />
        <Field {...f("phone")} label="Phone" type="tel" />
        <Field {...f("email")} label="Email" type="email" />
        <Field {...f("address")} label="Address" wide multiline />
      </Section>

      <Section title="Bank details (for customers paying in)">
        <Field {...f("bank_name")} label="Bank" />
        <Field {...f("account_name")} label="Account name" />
        <Field {...f("account_number")} label="Account number" />
      </Section>

      <Section title="Operations">
        <Field
          {...f("default_separation_rate_per_tonne")}
          label="Separation rate (₦ per tonne)"
          type="number"
          step="0.01"
          hint="Pre-filled on new lots. Fee = rate × net tonnes. Can be changed or waived per lot."
        />
        <Field
          {...f("weight_tolerance_pct")}
          label="Weight check tolerance (%)"
          type="number"
          step="0.01"
          hint="A lot is flagged when what came out differs from what went in by more than this."
        />
        <Field {...f("invoice_footer")} label="Invoice footer note" wide multiline />
      </Section>

      <div className="flex items-center gap-4">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-brand px-5 py-2.5 text-sm font-medium text-brand-ink transition hover:bg-brand-strong disabled:opacity-60"
        >
          {pending ? "Saving…" : "Save settings"}
        </button>
        <p role="status" className={cn("text-sm", state.error ? "text-danger" : "text-ok")}>
          {state.error ?? (state.ok ? "Saved." : "")}
        </p>
      </div>
    </form>
  );
}
