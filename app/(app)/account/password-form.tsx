"use client";

import { useRef } from "react";
import { KeyRound } from "lucide-react";
import { Button, Field, FormSection, inputClass } from "@/components/ui";
import { useFormAction } from "@/components/use-form-action";
import { changePassword } from "./actions";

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
