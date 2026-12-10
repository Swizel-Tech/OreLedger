"use client";

import { useRef } from "react";
import { KeyRound, LifeBuoy } from "lucide-react";
import { Button, Field, FormSection, inputClass } from "@/components/ui";
import { useFormAction } from "@/components/use-form-action";
import { changePassword, setRecoveryCode } from "./actions";

export function PasswordForm() {
  const ref = useRef<HTMLFormElement>(null);
  const { state, pending, onSubmit } = useFormAction(changePassword, () => ref.current?.reset());
  const e = state.fieldErrors ?? {};
  return (
    <form ref={ref} onSubmit={onSubmit} className="max-w-xl">
      <FormSection icon={KeyRound} tone="copper" title="Change your password" description="Use at least 8 characters that only you know.">
        <div className="grid gap-4">
          <Field label="New password" required error={e.password?.[0]}>
            <input name="password" type="password" required minLength={8} maxLength={72} autoComplete="new-password" className={inputClass} />
          </Field>
          <Field label="Type it again" required error={e.confirm?.[0]}>
            <input name="confirm" type="password" required minLength={8} maxLength={72} autoComplete="new-password" className={inputClass} />
          </Field>
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Change password"}
            </Button>
            <p role="status" className={state.error ? "text-sm text-danger" : "text-sm text-ok"}>
              {state.error && !Object.keys(e).length ? state.error : state.ok ? "Password changed." : ""}
            </p>
          </div>
        </div>
      </FormSection>
    </form>
  );
}

export function RecoveryForm({ isSet }: { isSet: boolean | null }) {
  const ref = useRef<HTMLFormElement>(null);
  const { state, pending, onSubmit } = useFormAction(setRecoveryCode, () => ref.current?.reset());
  const e = state.fieldErrors ?? {};
  const have = isSet || state.ok;
  return (
    <form ref={ref} onSubmit={onSubmit} className="mt-6 max-w-xl">
      <FormSection
        icon={LifeBuoy}
        tone="plum"
        title="Recovery code"
        description={
          have
            ? "You have a recovery code. If you forget your password, use it on the sign-in page to choose a new one. Set a new code here whenever you like."
            : "Set this now. If you ever forget your password, this code lets you choose a new one from the sign-in page. Without it, only the administrator can reset it."
        }
      >
        <div className="grid gap-4">
          <Field label={have ? "New recovery code" : "Recovery code"} required error={e.code?.[0]} hint="A word or number only you know, at least 6 characters. Not your password. Capitals and spaces do not matter.">
            <input name="code" type="password" required minLength={6} maxLength={60} autoComplete="off" className={inputClass} />
          </Field>
          <Field label="Type it again" required error={e.confirm?.[0]}>
            <input name="confirm" type="password" required minLength={6} maxLength={60} autoComplete="off" className={inputClass} />
          </Field>
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : have ? "Change recovery code" : "Save recovery code"}
            </Button>
            <p role="status" className={state.error ? "text-sm text-danger" : "text-sm text-ok"}>
              {state.error && !Object.keys(e).length ? state.error : state.ok ? "Recovery code saved." : ""}
            </p>
          </div>
        </div>
      </FormSection>
    </form>
  );
}
