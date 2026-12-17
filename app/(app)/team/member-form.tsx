"use client";

import { useState } from "react";
import { Eye, EyeOff, KeyRound, ShieldCheck, Shuffle, ToggleRight, UserRound } from "lucide-react";
import { Button, Field, FormSection, LinkButton, inputClass } from "@/components/ui";
import { useFormAction } from "@/components/use-form-action";
import { features } from "@/config/app";
import { cn } from "@/lib/utils";
import { hints, patterns } from "@/lib/validation";
import { createMember, setMemberPassword, updateMember } from "./actions";

export type Member = { user_id: string; full_name: string; email: string | null; role: "owner" | "admin" | "staff"; permissions: string[]; active: boolean };

function randomPassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint32Array(12));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

function PasswordInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [show, setShow] = useState(true);
  return (
    <span className="relative block">
      <input
        name="password"
        type={show ? "text" : "password"}
        required
        minLength={8}
        maxLength={72}
        autoComplete="new-password"
        value={value}
        onChange={(ev) => onChange(ev.target.value)}
        className={cn(inputClass, "pr-24 font-mono")}
      />
      <span className="absolute right-1.5 top-3 flex gap-1">
        <button type="button" onClick={() => onChange(randomPassword())} title="Make a strong password" aria-label="Make a strong password" className="grid size-8 place-items-center rounded-lg text-muted hover:bg-brand/10 hover:text-brand">
          <Shuffle className="size-4" />
        </button>
        <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-brand/10 hover:text-brand">
          {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </span>
    </span>
  );
}

/** An on/off switch drawn over a checkbox. */
function Switch({ name, value, checked, onChange, disabled }: { name: string; value?: string; checked: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  return (
    <span className="relative inline-flex h-6 w-11 shrink-0 items-center">
      <input type="checkbox" name={name} value={value} checked={checked} disabled={disabled} onChange={(ev) => onChange(ev.target.checked)} className="peer absolute inset-0 z-10 cursor-pointer opacity-0 disabled:cursor-not-allowed" />
      <span aria-hidden="true" className="h-6 w-11 rounded-full bg-muted/30 transition peer-checked:bg-brand peer-focus-visible:ring-4 peer-focus-visible:ring-brand/25 peer-disabled:opacity-50" />
      <span aria-hidden="true" className="absolute left-0.5 size-5 rounded-full bg-white shadow transition peer-checked:translate-x-5" />
    </span>
  );
}

export function MemberForm({ member, viewerIsOwner, isSelf }: { member?: Member; viewerIsOwner: boolean; isSelf?: boolean }) {
  const { state, pending, onSubmit } = useFormAction(
    member ? updateMember.bind(null, member.user_id) : createMember,
    undefined,
    member
      ? { title: "Change this person's access?", body: "What they can open in the app changes as soon as you save.", yes: "Yes, save changes" }
      : { title: "Add this person to the team?", body: "They will be able to sign in with the email and password you entered.", yes: "Yes, add them" },
  );
  const e = state.fieldErrors ?? {};
  const [role, setRole] = useState<"staff" | "admin">(member?.role === "admin" || member?.role === "owner" ? "admin" : "staff");
  const [on, setOn] = useState<string[]>(member?.permissions ?? ["lots", "stock"]);
  const [active, setActive] = useState(member?.active ?? true);
  const [password, setPassword] = useState("");
  // The owner's access, and your own, cannot be changed from here.
  const locked = member?.role === "owner" || Boolean(isSelf) || (member?.role === "admin" && !viewerIsOwner);

  return (
    <form onSubmit={onSubmit} className="flex max-w-3xl flex-col gap-6">
      <FormSection icon={UserRound} tone="slate" title="Who they are" description={member ? (member.email ?? undefined) : "They sign in with this email and the password you set."}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" required error={e.full_name?.[0]} wide={Boolean(member)}>
            <input name="full_name" required minLength={2} maxLength={160} pattern={patterns.name} title={hints.name} defaultValue={member?.full_name ?? ""} placeholder="e.g. Amina Yusuf" className={inputClass} />
          </Field>
          {!member && (
            <>
              <Field label="Email" required error={e.email?.[0]}>
                <input name="email" type="email" required maxLength={200} autoComplete="off" placeholder="name@example.com" className={inputClass} />
              </Field>
              <Field label="Temporary password" required error={e.password?.[0]} hint="Give it to them yourself. They can change it under their name in the menu." wide>
                <PasswordInput value={password} onChange={setPassword} />
              </Field>
            </>
          )}
        </div>
      </FormSection>

      <FormSection icon={ShieldCheck} tone="brand" title="Level of access" description={locked ? "This account's access cannot be changed here." : "Staff see only what you switch on below."}>
        <div className="grid gap-3 sm:grid-cols-2">
          {(["staff", "admin"] as const).map((r) => {
            const disabled = locked || (r === "admin" && !viewerIsOwner);
            return (
              <label key={r} className={cn("flex cursor-pointer gap-3 rounded-2xl border border-line p-4 transition has-checked:border-brand has-checked:bg-brand/8", disabled && "cursor-not-allowed opacity-60")}>
                <input type="radio" name="role" value={r} checked={role === r} disabled={disabled} onChange={() => setRole(r)} className="mt-1 size-4 accent-[var(--brand)]" />
                <span>
                  <span className="block text-[15px] font-semibold">{r === "staff" ? "Staff" : "Admin"}</span>
                  <span className="block text-sm text-muted">
                    {r === "staff" ? "Only the sections you switch on." : "Everything, including investors and staff accounts. Only the owner can give this."}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
        {/* A disabled radio is not sent with the form, so the level is repeated here. */}
        {locked && <input type="hidden" name="role" value={role} />}
      </FormSection>

      {role === "staff" && !locked && (
        <FormSection icon={ToggleRight} tone="ok" title="Sections they can open" description="Switch a section off and it disappears from their menu.">
          <ul className="grid gap-2 sm:grid-cols-2">
            {features.map((f) => {
              const checked = on.includes(f.key);
              return (
                <li key={f.key}>
                  <label className={cn("flex cursor-pointer items-center gap-3 rounded-2xl border p-3.5 transition", checked ? "border-brand/50 bg-brand/8" : "border-line")}>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{f.label}</span>
                      <span className="block text-xs text-muted">{f.hint}</span>
                    </span>
                    <Switch name="permissions" value={f.key} checked={checked} onChange={(v) => setOn(v ? [...on, f.key] : on.filter((k) => k !== f.key))} />
                  </label>
                </li>
              );
            })}
          </ul>
        </FormSection>
      )}

      {member && !locked && (
        <label className="glass flex cursor-pointer items-center gap-4 rounded-2xl p-4">
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">{active ? "Account is on" : "Account is switched off"}</span>
            <span className="block text-sm text-muted">Switch it off when someone leaves. They can no longer open anything; their past entries stay.</span>
          </span>
          <Switch name="active" checked={active} onChange={setActive} />
        </label>
      )}
      {member && locked && <input type="hidden" name="active" value="on" />}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : member ? "Save changes" : "Create account"}
        </Button>
        <LinkButton href="/team" variant="secondary">
          Cancel
        </LinkButton>
        {state.error && !Object.keys(e).length && (
          <p role="alert" className="text-sm text-danger">
            {state.error}
          </p>
        )}
      </div>
    </form>
  );
}

export function PasswordReset({ userId }: { userId: string }) {
  const [password, setPassword] = useState("");
  const { state, pending, onSubmit } = useFormAction(setMemberPassword.bind(null, userId), () => undefined, {
    title: "Set a new password for them?",
    body: "Their old password stops working straight away. Give them the new one yourself.",
    yes: "Yes, change it",
  });
  return (
    <form onSubmit={onSubmit} className="max-w-3xl">
      <FormSection icon={KeyRound} tone="copper" title="Set a new password" description="For when they forget it. Give them the new one yourself.">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-64 flex-1">
            <PasswordInput value={password} onChange={setPassword} />
          </div>
          <Button type="submit" variant="secondary" disabled={pending}>
            {pending ? "Saving…" : "Set password"}
          </Button>
        </div>
        <p role="status" className={cn("mt-2 text-sm", state.error ? "text-danger" : "text-ok")}>
          {state.error ?? (state.ok ? "Password changed. Copy it now; it is not shown again." : "")}
        </p>
      </FormSection>
    </form>
  );
}
