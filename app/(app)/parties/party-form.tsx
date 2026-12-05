"use client";

import { useFormAction } from "@/components/use-form-action";
import { Contact } from "lucide-react";
import { Button, Field, FormSection, LinkButton, inputClass } from "@/components/ui";
import { hints, patterns } from "@/lib/validation";
import { cn } from "@/lib/utils";
import { roleLabels, type Party, type PartyRole } from "@/lib/types";
import { saveParty } from "./actions";

const roles = Object.keys(roleLabels) as PartyRole[];

// Each role keeps the colour it has in the contacts list.
const roleChecked: Record<PartyRole, string> = {
  customer: "has-checked:border-slate has-checked:bg-slate/12 has-checked:text-slate",
  supplier: "has-checked:border-copper has-checked:bg-copper/12 has-checked:text-copper",
  buyer: "has-checked:border-ok has-checked:bg-ok/12 has-checked:text-ok",
  investor: "has-checked:border-plum has-checked:bg-plum/12 has-checked:text-plum",
  staff: "has-checked:border-brand has-checked:bg-brand/12 has-checked:text-brand",
  other: "has-checked:border-muted has-checked:bg-muted/12 has-checked:text-ink",
};

export function PartyForm({ party, defaultRole }: { party?: Party; defaultRole?: PartyRole }) {
  const { state, pending, onSubmit } = useFormAction(saveParty.bind(null, party?.id ?? null));
  const e = state.fieldErrors ?? {};
  const ticked = party?.roles ?? (defaultRole ? [defaultRole] : ["customer"]);

  return (
    <form onSubmit={onSubmit} className="flex max-w-3xl flex-col gap-6">
      <FormSection icon={Contact} tone="slate" title="Contact details" description="Who they are and how to reach them.">
       <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" required error={e.name?.[0]} hint="A person or a company. It needs letters, not just numbers." wide>
          <input name="name" required minLength={2} maxLength={160} pattern={patterns.name} title={hints.name} defaultValue={party?.name ?? ""} placeholder="e.g. Musa Ore Ltd" className={inputClass} />
        </Field>

        <fieldset className="sm:col-span-2">
          <legend className="text-sm font-medium">Roles</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {roles.map((r) => (
              <label key={r} className={cn("flex cursor-pointer items-center gap-2 rounded-full border border-line px-3.5 py-1.5 text-sm transition has-checked:font-medium", roleChecked[r])}>
                <input type="checkbox" name="roles" value={r} defaultChecked={ticked.includes(r)} className="size-4 accent-[var(--brand)]" />
                {roleLabels[r]}
              </label>
            ))}
          </div>
          {e.roles?.[0] ? (
            <p className="mt-1 text-xs text-danger">{e.roles[0]}</p>
          ) : (
            <p className="mt-1 text-xs text-muted">One contact can hold several roles.</p>
          )}
        </fieldset>

        <Field label="Phone" error={e.phone?.[0]}>
          <input name="phone" type="tel" inputMode="tel" pattern={patterns.phone} title={hints.phone} placeholder="0803 123 4567" defaultValue={party?.phone ?? ""} className={inputClass} />
        </Field>
        <Field label="Email" error={e.email?.[0]}>
          <input name="email" type="email" maxLength={200} placeholder="name@example.com" defaultValue={party?.email ?? ""} className={inputClass} />
        </Field>
        <Field label="Address" error={e.address?.[0]} wide>
          <textarea name="address" rows={2} defaultValue={party?.address ?? ""} className={inputClass} />
        </Field>
        <Field label="Notes" error={e.notes?.[0]} wide>
          <textarea name="notes" rows={2} defaultValue={party?.notes ?? ""} className={inputClass} />
        </Field>

        {party && (
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" name="is_active" defaultChecked={party.is_active} className="size-4 accent-[var(--brand)]" />
            Active (untick to hide from pick-lists; history is kept)
          </label>
        )}
       </div>
      </FormSection>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : party ? "Save changes" : "Add contact"}
        </Button>
        <LinkButton href="/parties" variant="secondary">
          Cancel
        </LinkButton>
        {state.error && (
          <p role="alert" className="text-sm text-danger">
            {state.error}
          </p>
        )}
      </div>
    </form>
  );
}
