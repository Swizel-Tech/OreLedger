"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Eye, EyeOff } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const EMAIL_KEY = "wendish:last-email";

function savedEmail() {
  try {
    return localStorage.getItem(EMAIL_KEY) ?? "";
  } catch {
    return "";
  }
}

const noSubscribe = () => () => {};

export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  // The last email used on this device, so only the password needs typing.
  const remembered = useSyncExternalStore(noSubscribe, savedEmail, () => "");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const { error } = await createClient().auth.signInWithPassword({
      email,
      password: String(form.get("password") ?? ""),
    });
    if (error) {
      setError(error.message === "Invalid login credentials" ? "Wrong email or password." : error.message);
      setPending(false);
      return;
    }
    try {
      localStorage.setItem(EMAIL_KEY, email);
    } catch {
      // Storage unavailable: the email just won't be pre-filled next time.
    }
    router.replace(next);
    router.refresh();
  }

  const input =
    "mt-1.5 block w-full rounded-xl border border-line bg-surface px-3.5 py-3 text-[15px] outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/15";

  return (
    <form onSubmit={onSubmit} className="mt-7 flex flex-col gap-4">
      <label className="text-sm font-medium">
        Email
        <input key={remembered} name="email" type="email" autoComplete="username" required defaultValue={remembered} placeholder="you@example.com" className={input} />
      </label>
      <label className="text-sm font-medium">
        Password
        <span className="relative block">
          <input
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            className={`${input} pr-12`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            title={showPassword ? "Hide password" : "Show password"}
            className="absolute inset-y-0 right-1.5 top-1.5 grid w-10 place-items-center rounded-lg text-muted transition hover:text-ink"
          >
            {showPassword ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
          </button>
        </span>
      </label>
      {error && (
        <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="gloss mt-2 rounded-xl bg-gradient-to-b from-highlight to-brand px-4 py-3 text-[15px] font-medium text-brand-ink shadow-lg shadow-brand/30 transition hover:brightness-110 disabled:opacity-60"
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
      <p className="text-center text-xs text-muted">You stay signed in on this device until you sign out.</p>
    </form>
  );
}
