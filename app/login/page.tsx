import type { Metadata } from "next";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { appConfig } from "@/config/app";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

function safeNext(value: string | string[] | undefined) {
  const v = Array.isArray(value) ? value[0] : value;
  return v && v.startsWith("/") && !v.startsWith("//") ? v : "/dashboard";
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const configured = getSupabaseEnv() !== null;

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-side p-12 text-side-ink lg:flex">
        <div className="flex items-center gap-3 text-white">
          <BrandMark className="size-10" />
          <span className="font-display text-xl font-semibold">{appConfig.name}</span>
        </div>
        <div className="max-w-md">
          <p className="font-display text-4xl font-semibold leading-tight text-white">
            Every truckload, weighed in, separated and settled.
          </p>
          <p className="mt-4 text-side-muted">
            Lots, separation fees, buy-outs, stock, invoices and investors in one private ledger.
          </p>
        </div>
        <p className="text-xs text-side-muted">Private system · authorised users only</p>
        <svg
          aria-hidden="true"
          viewBox="0 0 400 400"
          className="pointer-events-none absolute -right-24 -bottom-24 size-[28rem] opacity-[0.07]"
        >
          <path d="M60 260 130 70l110 45 100-55-30 210-140 70z" fill="currentColor" />
        </svg>
      </section>

      <section className="flex flex-col px-6 py-8 sm:px-12">
        <div className="flex justify-end">
          <ThemeToggle />
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <BrandMark className="size-10" />
            <span className="font-display text-xl font-semibold">{appConfig.name}</span>
          </div>
          <h1 className="font-display text-4xl font-semibold">Welcome back</h1>
          <p className="mt-1.5 text-[15px] text-muted">Sign in with the email and password set up for you.</p>

          {configured ? (
            <LoginForm next={safeNext(params.next)} />
          ) : (
            <div role="alert" className="mt-6 rounded-lg border border-warn/40 bg-warn/10 p-4 text-sm">
              <p className="font-medium text-warn">Database not connected</p>
              <p className="mt-1 text-muted">
                Set <code className="font-mono text-xs">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
                <code className="font-mono text-xs">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> in{" "}
                <code className="font-mono text-xs">.env.local</code> (or in Vercel), then restart.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
