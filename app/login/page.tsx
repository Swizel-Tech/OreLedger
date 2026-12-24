import type { Metadata } from "next";
import Link from "next/link";
import { Smartphone } from "lucide-react";
import { InstallButton } from "@/components/pwa";
import { BrandMark, BrandWordmark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { appConfig } from "@/config/app";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: { absolute: `${appConfig.name} | ${appConfig.tagline}` } };

function safeNext(value: string | string[] | undefined) {
  const v = Array.isArray(value) ? value[0] : value;
  return v && v.startsWith("/") && !v.startsWith("//") ? v : "/dashboard";
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const configured = getSupabaseEnv() !== null;

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="login-stage relative hidden flex-col overflow-hidden p-10 text-side-ink lg:flex">
        {/* The shed at work: ore rides the belt in, and a loaded truck heads out. */}
        <svg aria-hidden="true" viewBox="0 0 640 400" preserveAspectRatio="xMidYMax slice" className="absolute inset-x-0 bottom-0 h-[58%] w-full">
          <defs>
            <linearGradient id="hill-far" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1a4f86" />
              <stop offset="100%" stopColor="#12365f" />
            </linearGradient>
            <linearGradient id="hill-near" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#123a66" />
              <stop offset="100%" stopColor="#0b2545" />
            </linearGradient>
            <radialGradient id="moon" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#5cc8ff" stopOpacity=".55" />
              <stop offset="100%" stopColor="#5cc8ff" stopOpacity="0" />
            </radialGradient>
          </defs>

          <circle className="scene-glow" cx="500" cy="70" r="120" fill="url(#moon)" />
          <circle cx="500" cy="70" r="26" fill="#bfe8ff" />
          <g fill="#ffffff">
            <circle className="scene-star" cx="70" cy="40" r="1.6" />
            <circle className="scene-star scene-star-b" cx="170" cy="86" r="1.2" />
            <circle className="scene-star scene-star-c" cx="290" cy="34" r="1.5" />
            <circle className="scene-star scene-star-b" cx="388" cy="110" r="1.1" />
            <circle className="scene-star scene-star-c" cx="600" cy="150" r="1.4" />
          </g>

          {/* Hills, with the cut benches of an open pit on the far one */}
          <path d="M0 250 90 170l70 46 96-104 92 96 70-58 120 110 102-50v190H0z" fill="url(#hill-far)" />
          <g stroke="#5cc8ff" strokeOpacity=".22" strokeWidth="1.5" fill="none">
            <path d="M196 178h118M180 198h150M166 218h178" />
          </g>
          <path d="M0 300c80-34 150-40 230-22s150 30 240 4 120-30 170-18v136H0z" fill="url(#hill-near)" />

          {/* Headframe with its winding wheel */}
          <g stroke="#8fc4ee" strokeWidth="3" strokeLinecap="round" fill="none">
            <path d="M92 300 112 196M148 300 128 196M112 196h16M100 262h40M106 230h28M104 246l32-16M136 262l-28-16" />
            <path d="M120 186 196 286" strokeOpacity=".6" />
          </g>
          <g className="scene-spin scene-spin-slow">
            <circle cx="120" cy="186" r="13" fill="none" stroke="#bfe8ff" strokeWidth="3" />
            <path d="M120 173v26M107 186h26" stroke="#bfe8ff" strokeWidth="2" />
          </g>

          {/* The shed, with a belt carrying ore up into it */}
          <path d="M300 304v-58l62-30 62 30v58z" fill="#16436f" />
          <path d="M292 250l70-36 70 36" fill="none" stroke="#5cc8ff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          <g stroke="#0b2545" strokeOpacity=".5" strokeWidth="2">
            <path d="M318 256v48M334 250v54M350 244v60M374 244v60M390 250v54M406 256v48" />
          </g>
          <rect x="350" y="270" width="24" height="34" rx="2" fill="#0b2545" />
          <path d="M196 300 318 236" stroke="#0b2545" strokeWidth="9" strokeLinecap="round" />
          <path className="scene-belt" d="M196 300 318 236" stroke="#f0d08a" strokeWidth="4" strokeLinecap="round" strokeDasharray="5 15" />
          <path d="M206 306v14M262 278v32M300 258v46" stroke="#8fc4ee" strokeWidth="3" strokeLinecap="round" />

          {/* What comes out, sorted into three piles */}
          <path d="M440 304l20-26 20 26z" fill="#5cc8ff" />
          <path d="M474 304l24-34 24 34z" fill="#e3bb6a" />
          <path d="M516 304l18-22 18 22z" fill="#e58a57" />

          {/* The road and the truck */}
          <path d="M0 344h640" stroke="#5cc8ff" strokeOpacity=".25" strokeWidth="2" strokeDasharray="22 16" className="scene-road" />
          <g className="scene-truck">
            <g className="scene-bounce">
              <circle className="scene-dust" cx="-6" cy="330" r="6" fill="#ffffff" />
              <circle className="scene-dust scene-dust-b" cx="-20" cy="326" r="9" fill="#ffffff" />
              <path d="M8 304c8-16 22-20 34-14s22 2 30-4 18-2 22 18z" fill="#e58a57" />
              <path d="M30 300c6-8 14-9 20-5s12 2 16-2 10 0 12 7z" fill="#e3bb6a" />
              <path d="M2 304h96l-8 22H12z" fill="#2ea3ec" />
              <path d="M100 326v-30h26l16 14v16z" fill="#a8e1ff" />
              <path d="M108 302h16l10 9h-26z" fill="#0b2545" fillOpacity=".75" />
              <rect x="10" y="324" width="134" height="6" rx="2" fill="#0f3a6b" />
            </g>
            <g className="scene-spin scene-spin-fast">
              <circle cx="34" cy="334" r="11" fill="#061729" />
              <circle cx="34" cy="334" r="4.5" fill="#8fc4ee" />
              <circle cx="40" cy="334" r="1.6" fill="#061729" />
            </g>
            <g className="scene-spin scene-spin-fast">
              <circle cx="70" cy="334" r="11" fill="#061729" />
              <circle cx="70" cy="334" r="4.5" fill="#8fc4ee" />
              <circle cx="76" cy="334" r="1.6" fill="#061729" />
            </g>
            <g className="scene-spin scene-spin-fast">
              <circle cx="122" cy="334" r="11" fill="#061729" />
              <circle cx="122" cy="334" r="4.5" fill="#8fc4ee" />
              <circle cx="128" cy="334" r="1.6" fill="#061729" />
            </g>
          </g>
          <rect x="0" y="346" width="640" height="54" fill="#0b2545" />
        </svg>

        {/* One card holds the name, the line and the three steps, so the panel reads as a whole. */}
        <div className="login-glass relative z-10 max-w-lg rounded-[2rem] p-8">
          <div className="flex items-center gap-4">
            <BrandMark className="size-14" />
            <div className="border-l border-white/20 pl-4 leading-none">
              <BrandWordmark className="h-6 text-white" />
              <p className="mt-2.5 text-sm font-medium text-leaf-soft">{appConfig.tagline}</p>
            </div>
          </div>
          <p className="font-display mt-8 text-balance text-[2.35rem] font-semibold leading-[1.08] text-white">{appConfig.promise}</p>
          <ul className="mt-6 flex flex-wrap gap-2 text-sm font-medium text-white">
            <li className="rounded-full border border-white/20 bg-sky-400/25 px-3.5 py-1.5">Trucks on the scale</li>
            <li className="rounded-full border border-white/20 bg-leaf/30 px-3.5 py-1.5">Minerals in stock</li>
            <li className="rounded-full border border-white/20 bg-teal-300/25 px-3.5 py-1.5">Money in and out</li>
          </ul>
          <p className="mt-6 text-xs text-side-ink/70">Only your own team can see your records. Powered by {appConfig.maker}.</p>
        </div>
      </section>

      <section className="flex flex-col px-6 py-8 sm:px-12">
        <div className="flex justify-end">
          <ThemeToggle />
        </div>
        <div className="glass mx-auto my-auto w-full max-w-md rounded-[2rem] p-7 sm:p-9">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <BrandMark className="size-11" />
            <span className="leading-none">
              <BrandWordmark className="h-[18px] text-ink" />
              <span className="mt-2 block text-xs font-medium text-brand">{appConfig.tagline}</span>
            </span>
          </div>
          <h1 className="font-display text-4xl font-semibold">Sign in to your shed</h1>
          <p className="mt-1.5 text-[15px] text-muted">Use the email and password your manager set up for you.</p>

          {configured ? (
            <>
              <LoginForm next={safeNext(params.next)} />
              <p className="mt-6 text-center text-sm text-muted">
                New to {appConfig.name}?{" "}
                <Link href="/register" className="font-semibold text-brand underline-offset-2 hover:underline">
                  Register your business
                </Link>
              </p>
              <InstallButton className="mx-auto mt-6 flex items-center gap-2 text-sm font-medium text-brand lg:hidden">
                <Smartphone className="size-4" aria-hidden="true" /> Install the app on this phone
              </InstallButton>
            </>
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
        {/* The big panel says this on larger screens; phones only have this column. */}
        <p className="mt-6 text-center text-xs text-muted lg:hidden">
          Only your own team can see your records.
          <br />
          Powered by {appConfig.maker}
        </p>
      </section>
    </div>
  );
}
