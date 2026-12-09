"use client";

import { useFormAction } from "@/components/use-form-action";
import { BellRing, Building2, Landmark, SlidersHorizontal } from "lucide-react";
import { MoneyInput } from "@/components/money-input";
import { FormSection } from "@/components/ui";
import { cn } from "@/lib/utils";
import { saveSettings } from "./actions";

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
  monthly_target_tonnes: number;
  alert_email: string | null;
  alerts_enabled: boolean;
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
    "mt-1.5 block w-full rounded-xl border bg-surface px-3.5 py-2.5 text-[15px] outline-none transition focus:ring-4 focus:ring-brand/15",
    errors?.length ? "border-danger" : "border-line focus:border-brand",
  );
  return (
    <label className={cn("text-sm font-medium", wide && "sm:col-span-2")}>
      {label}
      {multiline ? (
        <textarea name={name} rows={3} defaultValue={defaultValue ?? ""} className={cls} />
      ) : (
        // Amounts and tonnages show commas as they are typed; percentages stay plain.
        type === "amount" ? (
          <MoneyInput name={name} defaultValue={defaultValue ?? ""} className={cls} />
        ) : (
          <input name={name} type={type} step={step} defaultValue={defaultValue ?? ""} className={cls} />
        )
      )}
      {errors?.length ? (
        <span className="mt-1 block text-xs font-normal text-danger">{errors[0]}</span>
      ) : hint ? (
        <span className="mt-1 block text-xs font-normal text-muted">{hint}</span>
      ) : null}
    </label>
  );
}

export function SettingsForm({ initial, emailReady }: { initial: SettingsValues; emailReady: boolean }) {
  const { state, pending, onSubmit } = useFormAction(saveSettings);
  const e = state.fieldErrors ?? {};
  const f = (name: Exclude<keyof SettingsValues, "alerts_enabled">) => ({ name, defaultValue: initial[name], errors: e[name] });

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6">
      <FormSection icon={Building2} tone="slate" title="Business details" description="Shown at the top of every invoice.">
        <div className="grid gap-4 sm:grid-cols-2">
        <Field {...f("business_name")} label="Business name" hint="Trading name at the top of invoices." />
        <Field {...f("legal_name")} label="Registered name" />
        <Field {...f("rc_number")} label="RC number" />
        <Field {...f("phone")} label="Phone" type="tel" />
        <Field {...f("email")} label="Email" type="email" />
        <Field {...f("address")} label="Address" wide multiline />
        </div>
      </FormSection>

      <FormSection icon={Landmark} tone="brass" title="Bank details" description="Where customers pay in.">
        <div className="grid gap-4 sm:grid-cols-2">
        <Field {...f("bank_name")} label="Bank" />
        <Field {...f("account_name")} label="Account name" />
        <Field {...f("account_number")} label="Account number" />
        </div>
      </FormSection>

      <FormSection icon={SlidersHorizontal} tone="copper" title="Operations" description="Rates, targets and the weight check.">
        <div className="grid gap-4 sm:grid-cols-2">
        <Field
          {...f("default_separation_rate_per_tonne")}
          label="Separation rate (₦ per tonne)"
          type="amount"
          hint="Pre-filled on new goods in. Fee = rate × net tonnes. Can be changed or waived per delivery."
        />
        <Field
          {...f("weight_tolerance_pct")}
          label="Weight check tolerance (%)"
          type="number"
          step="0.01"
          hint="A delivery is flagged when what came out differs from what went in by more than this."
        />
        <Field
          {...f("monthly_target_tonnes")}
          label="Monthly intake target (tonnes)"
          type="amount"
          hint="The dashboard tracks each month's tonnage against this. Leave 0 for no target."
        />
        <Field {...f("invoice_footer")} label="Invoice footer note" wide multiline />
        </div>
      </FormSection>

      <FormSection icon={BellRing} tone="plum" title="Email alerts" description="Sent when a truck is weighed in, a delivery fails the weight check, an invoice is issued or a payment is recorded.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field {...f("alert_email")} label="Send alerts to" hint="One or more addresses, separated by commas." wide />
          <label className="flex items-center gap-2.5 text-sm font-medium sm:col-span-2">
            <input type="checkbox" name="alerts_enabled" defaultChecked={initial.alerts_enabled ?? true} className="size-4 accent-[var(--brand)]" />
            Alerts switched on
          </label>
          <p className={cn("rounded-xl px-4 py-3 text-sm sm:col-span-2", emailReady ? "bg-ok/10 text-ok" : "bg-accent/10 text-warn")}>
            {emailReady
              ? "The email service is connected. Alerts go out as things happen."
              : "The email service is not connected yet, so no emails are sent. Add RESEND_API_KEY in Vercel (see the README) to switch it on. Alerts still show in the bell."}
          </p>
        </div>
      </FormSection>

      <div className="flex items-center gap-4">
        <button
          type="submit"
          disabled={pending}
          className="rounded-xl bg-brand px-5 py-2.5 text-sm font-medium text-brand-ink shadow-sm transition hover:bg-brand-strong disabled:opacity-60"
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
