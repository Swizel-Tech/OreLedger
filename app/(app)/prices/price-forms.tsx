"use client";

import { useRef } from "react";
import { MapPin, RefreshCw } from "lucide-react";
import { DateInput } from "@/components/date-input";
import { MoneyInput } from "@/components/money-input";
import { Button, Field, FormSection, inputClass } from "@/components/ui";
import { useFormAction } from "@/components/use-form-action";
import { cn } from "@/lib/utils";
import { refreshNow, saveLocalPrice, saveRate } from "./actions";

/** Reads every price source again. `label` changes for the very first time, when the page is still empty. */
export function RefreshButton({ label = "Refresh now", primary }: { label?: string; primary?: boolean }) {
  const { state, pending, onSubmit } = useFormAction(refreshNow);
  return (
    <form onSubmit={onSubmit} className={cn("flex flex-col gap-1.5", primary ? "items-center" : "items-end")}>
      <Button type="submit" variant={primary ? "primary" : "secondary"} disabled={pending}>
        <RefreshCw className={cn("size-4", pending && "animate-spin")} aria-hidden="true" /> {pending ? "Getting prices…" : label}
      </Button>
      {state.error && (
        <p role="alert" className={cn("max-w-xs text-xs", state.ok ? "text-warn" : "text-danger")}>
          {state.error}
        </p>
      )}
      {state.ok && !state.error && !pending && <p className="text-xs text-ok">Prices are up to date.</p>}
    </form>
  );
}

export function RateForm({ value, canEdit }: { value: number | null; canEdit: boolean }) {
  const { state, pending, onSubmit } = useFormAction(saveRate);
  if (!canEdit) {
    return <p className="text-sm text-muted">{value ? `World prices are shown in naira at ₦${value.toLocaleString("en-NG")} to the dollar.` : "World prices are in US dollars."}</p>;
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-start gap-3">
      <div className="w-56 max-w-full">
        <Field label="Naira for one US dollar" hint="Used to show world prices in naira. Leave empty for dollars only.">
          <MoneyInput name="usd_ngn_rate" defaultValue={value} placeholder="e.g. 1,550" className={inputClass} />
        </Field>
      </div>
      <Button type="submit" variant="secondary" small disabled={pending} className="mt-8">
        {pending ? "Saving…" : "Save rate"}
      </Button>
      {state.ok && !pending && <p className="mt-9 text-sm text-ok">Saved.</p>}
      {state.error && (
        <p role="alert" className="mt-9 text-sm text-danger">
          {state.error}
        </p>
      )}
    </form>
  );
}

export function LocalPriceForm({ minerals, today }: { minerals: { id: string; name: string }[]; today: string }) {
  const ref = useRef<HTMLFormElement>(null);
  const { state, pending, onSubmit } = useFormAction(saveLocalPrice, () => ref.current?.reset());
  const e = state.fieldErrors ?? {};
  return (
    <form ref={ref} onSubmit={onSubmit}>
      <FormSection
        icon={MapPin}
        tone="copper"
        title="Set a local price"
        description="What the shed pays and charges per tonne. Each change is kept, so the page shows whether a price went up or down."
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Mineral" required error={e.mineral_id?.[0]}>
            <select name="mineral_id" required defaultValue="" className={inputClass}>
              <option value="">Choose…</option>
              {minerals.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="We buy at (₦ per tonne)" error={e.buy?.[0]}>
            <MoneyInput name="buy" className={inputClass} />
          </Field>
          <Field label="We sell at (₦ per tonne)" error={e.sell?.[0]}>
            <MoneyInput name="sell" className={inputClass} />
          </Field>
          <Field label="From" required error={e.effective_from?.[0]}>
            <DateInput name="effective_from" required max={today} defaultValue={today} className={inputClass} />
          </Field>
          <Field label="Notes" error={e.notes?.[0]} wide>
            <input name="notes" maxLength={300} placeholder="e.g. Jos market, 60% grade" className={inputClass} />
          </Field>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save price"}
          </Button>
          {state.ok && !pending && <p className="text-sm text-ok">Saved.</p>}
          {state.error && (
            <p role="alert" className="text-sm text-danger">
              {state.error}
            </p>
          )}
        </div>
      </FormSection>
    </form>
  );
}
