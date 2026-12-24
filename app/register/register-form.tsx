"use client";

import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { Button, Field, inputClass } from "@/components/ui";
import { useFormAction } from "@/components/use-form-action";
import { registerCompany } from "./actions";

export function RegisterForm({ appName }: { appName: string }) {
  const { state, pending, onSubmit } = useFormAction(registerCompany);
  const e = state.fieldErrors ?? {};

  if (state.ok) {
    return (
      <div className="mt-6 text-center" role="status">
        <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-ok/12 text-ok">
          <CircleCheck className="size-6" aria-hidden="true" />
        </span>
        <p className="font-display mt-4 text-2xl font-semibold">Registered</p>
        <p className="mt-2 text-[15px] text-muted">
          {appName} checks every new business before it goes live. Sign in with your email and password to see whether you have been approved.
        </p>
        <Link href="/login" className="mt-6 inline-block text-sm font-semibold text-brand underline-offset-2 hover:underline">
          Go to sign in
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
      <Field label="Business name" required error={e.company?.[0]}>
        <input name="company" required maxLength={120} autoComplete="organization" placeholder="e.g. Plateau Minerals Limited" className={inputClass} />
      </Field>
      <Field label="Where the shed is" required error={e.shed_address?.[0]}>
        <input name="shed_address" required maxLength={300} autoComplete="street-address" placeholder="Street, town and state" className={inputClass} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name" required error={e.contact_name?.[0]}>
          <input name="contact_name" required maxLength={120} autoComplete="name" className={inputClass} />
        </Field>
        <Field label="Phone number" required error={e.phone?.[0]}>
          <input name="phone" type="tel" required inputMode="tel" autoComplete="tel" placeholder="0803 123 4567" className={inputClass} />
        </Field>
      </div>
      <Field label="Email" required hint="You will sign in with this." error={e.email?.[0]}>
        <input name="email" type="email" required autoComplete="email" placeholder="you@example.com" className={inputClass} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Password" required hint="At least 8 characters." error={e.password?.[0]}>
          <input name="password" type="password" required minLength={8} autoComplete="new-password" className={inputClass} />
        </Field>
        <Field label="Password again" required error={e.confirm?.[0]}>
          <input name="confirm" type="password" required minLength={8} autoComplete="new-password" className={inputClass} />
        </Field>
      </div>
      <Field label="Anything we should know" hint="Optional: the minerals you handle, how many people will use it." error={e.notes?.[0]}>
        <textarea name="notes" rows={2} maxLength={500} className={inputClass} />
      </Field>
      {/* Not for people: hidden from sight and from screen readers. */}
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] size-px opacity-0" />

      {state.error && (
        <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {state.error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Registering…" : "Register my business"}
      </Button>
      <p className="text-center text-sm text-muted">
        Already registered?{" "}
        <Link href="/login" className="font-semibold text-brand underline-offset-2 hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
