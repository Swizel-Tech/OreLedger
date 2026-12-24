import type { Metadata } from "next";
import { BrandMark, BrandWordmark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { appConfig } from "@/config/app";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: { absolute: `Register your business | ${appConfig.name}` } };

export default function RegisterPage() {
  return (
    <div className="app-backdrop flex min-h-dvh flex-col px-6 py-8 sm:px-12">
      <div className="flex justify-end">
        <ThemeToggle />
      </div>
      <div className="glass mx-auto my-auto w-full max-w-xl rounded-[2rem] p-7 sm:p-9">
        <div className="mb-8 flex items-center gap-3">
          <BrandMark className="size-11" />
          <span className="leading-none">
            <BrandWordmark className="h-[18px] text-ink" />
            <span className="mt-2 block text-xs font-medium text-brand">{appConfig.tagline}</span>
          </span>
        </div>
        <h1 className="font-display text-4xl font-semibold">Register your business</h1>
        <p className="mt-1.5 text-[15px] text-muted">
          Your own shed records: goods in, separation, stock, sales, invoices and investors. Only your team sees them.
        </p>
        <RegisterForm appName={appConfig.name} />
      </div>
      <p className="mt-6 text-center text-xs text-muted">Powered by {appConfig.maker}</p>
    </div>
  );
}
