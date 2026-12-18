"use client";

import { useFormAction } from "@/components/use-form-action";
import { Building2, Landmark, SlidersHorizontal, TrendingUp } from "lucide-react";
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
  invoice_footer: string | null;
  invest_fixed_rate_min: number;
  invest_fixed_rate_pa: number;
  invest_flexible_rate_pa: number | null;
  invest_wht_pct: number;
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

export function SettingsForm({ initial }: { initial: SettingsValues }) {
  const { state, pending, onSubmit } = useFormAction(saveSettings);
  const e = state.fieldErrors ?? {};
  const f = (name: keyof SettingsValues) => ({ name, defaultValue: initial[name], errors: e[name] });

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

      <FormSection icon={TrendingUp} tone="plum" title="Investment plans" description="The rates used when a new investment is recorded. Changing them does not touch agreements already made.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field {...f("invest_fixed_rate_min")} label="Fixed plan: lowest rate (% a year)" type="number" step="0.001" hint="The fixed plan is a range. This is the least that can be agreed." />
          <Field
            {...f("invest_fixed_rate_pa")}
            label="Fixed plan: highest rate (% a year)"
            type="number"
            step="0.001"
            hint="The rate is agreed per investor inside the range, then split by the months invested."
          />
          <Field
            {...f("invest_flexible_rate_pa")}
            label="Flexible plan rate today (% a year)"
            type="number"
            step="0.001"
            hint="Set by market forces, so update it as it changes. Leave empty if there is no rate today."
          />
          <Field {...f("invest_wht_pct")} label="Withholding tax on interest (%)" type="number" step="0.01" hint="Taken off the interest. Put 0 for none." />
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
