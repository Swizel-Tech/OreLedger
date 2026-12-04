import type { Metadata } from "next";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { appConfig } from "@/config/app";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: { absolute: "Wendish Global Limited | Tin Shed ERP" } };

function safeNext(value: string | string[] | undefined) {
  const v = Array.isArray(value) ? value[0] : value;
  return v && v.startsWith("/") && !v.startsWith("//") ? v : "/dashboard";
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const configured = getSupabaseEnv() !== null;

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="login-stage relative hidden flex-col justify-between overflow-hidden p-12 text-side-ink lg:flex">
        <div className="relative z-10 flex items-center gap-3 text-white">
          <BrandMark className="size-10" />
          <span className="font-display text-xl font-semibold">{appConfig.name}</span>
        </div>

        {/* The separator: three minerals circling the mark, each on its own track. */}
        <svg aria-hidden="true" viewBox="0 0 400 400" className="relative z-10 mx-auto w-full max-w-[26rem]">
          <defs>
            <radialGradient id="core" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#5cc8ff" stopOpacity=".35" />
              <stop offset="100%" stopColor="#5cc8ff" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="sweep" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#5cc8ff" />
              <stop offset="100%" stopColor="#5cc8ff" stopOpacity="0" />
            </linearGradient>
          </defs>

          <circle className="login-pulse" cx="200" cy="200" r="150" fill="url(#core)" />
          <circle cx="200" cy="200" r="178" fill="none" stroke="#ffffff" strokeOpacity=".08" />
          <circle className="login-orbit login-orbit-slow" cx="200" cy="200" r="178" fill="none" stroke="#5cc8ff" strokeOpacity=".5" strokeDasharray="2 14" strokeLinecap="round" strokeWidth="2" />
          <circle cx="200" cy="200" r="132" fill="none" stroke="#ffffff" strokeOpacity=".1" />
          <circle cx="200" cy="200" r="86" fill="none" stroke="#ffffff" strokeOpacity=".12" />

          <g className="login-orbit login-orbit-fast">
            <path d="M200 22a178 178 0 0 1 154 89" fill="none" stroke="url(#sweep)" strokeWidth="3" strokeLinecap="round" />
          </g>

          <g className="login-orbit login-orbit-a">
            <path d="M370 192h8v20z" fill="#a8e1ff" />
            <path d="M378 192h8l-8 20z" fill="#2ea3ec" />
          </g>
          <g className="login-orbit login-orbit-b">
            <path d="M61 190h7v18z" fill="#f0d08a" />
            <path d="M68 190h7l-7 18z" fill="#b5862f" />
          </g>
          <g className="login-orbit login-orbit-c">
            <path d="M194 107h6v15z" fill="#f2b08a" />
            <path d="M200 107h6l-6 15z" fill="#c4622d" />
          </g>

          <g transform="translate(140 140) scale(3)">
            <rect width="40" height="40" rx="11" fill="#0f3a6b" />
            <rect x=".5" y=".5" width="39" height="39" rx="10.5" fill="none" stroke="#5cc8ff" strokeOpacity=".5" />
            <path d="M7 12h6.5v17z" fill="#a8e1ff" />
            <path d="M13.5 12H20l-6.5 17z" fill="#2ea3ec" />
            <path d="M20 12h6.5v17z" fill="#a8e1ff" />
            <path d="M26.5 12H33l-6.5 17z" fill="#2ea3ec" />
          </g>
        </svg>

        <div className="relative z-10">
          <p className="font-display text-5xl font-semibold leading-[1.05] text-white">
            Weighed.
            <br />
            Separated.
            <br />
            Settled.
          </p>
          <p className="mt-5 text-xs text-side-muted">Private system. Authorised users only.</p>
        </div>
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
