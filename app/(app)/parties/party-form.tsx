"use client";

import { useFormAction } from "@/components/use-form-action";
import { Button, Field, LinkButton, inputClass } from "@/components/ui";
import { roleLabels, type Party, type PartyRole } from "@/lib/types";
import { saveParty } from "./actions";

const roles = Object.keys(roleLabels) as PartyRole[];

export function PartyForm({ party, defaultRole }: { party?: Party; defaultRole?: PartyRole }) {
  const { state, pending, onSubmit } = useFormAction(saveParty.bind(null, party?.id ?? null));
  const e = state.fieldErrors ?? {};
  const ticked = party?.roles ?? (defaultRole ? [defaultRole] : ["customer"]);

  return (
    <form onSubmit={onSubmit} className="flex max-w-3xl flex-col gap-6">
      <div className="grid gap-4 rounded-xl border border-line bg-surface p-5 sm:grid-cols-2">
        <Field label="Name" error={e.name?.[0]} wide>
          <input name="name" required defaultValue={party?.name ?? ""} className={inputClass} />
        </Field>

        <fieldset className="sm:col-span-2">
          <legend className="text-sm font-medium">Roles</legend>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
            {roles.map((r) => (
              <label key={r} className="flex items-center gap-2 text-sm">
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
          <input name="phone" type="tel" defaultValue={party?.phone ?? ""} className={inputClass} />
        </Field>
        <Field label="Email" error={e.email?.[0]}>
          <input name="email" type="email" defaultValue={party?.email ?? ""} className={inputClass} />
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
