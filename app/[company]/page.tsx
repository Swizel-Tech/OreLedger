import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BrandWordmark, CompanyMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { appConfig } from "@/config/app";
import { brandCss } from "@/lib/branding";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getSignedInUser } from "@/lib/supabase/server";
import { LoginForm } from "../login/login-form";

type PublicCompany = { name: string; slug: string; logo: string | null; brand_color: string | null; menu_color: string | null };

/** What a company's sign-in page may show before anyone signs in: its name, logo and colours. Nothing else. */
async function load(slug: string): Promise<PublicCompany | null> {
  if (!getSupabaseEnv() || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("company_public", { p_slug: slug });
  return ((data ?? []) as PublicCompany[])[0] ?? null;
}

export async function generateMetadata({ params }: { params: Promise<{ company: string }> }): Promise<Metadata> {
  const company = await load((await params).company.toLowerCase());
  return { title: { absolute: company ? `Sign in | ${company.name}` : appConfig.name } };
}

/**
 * A company's own sign-in page, at its own address (for example /wendish):
 * the same sign-in as everywhere else, wearing the company's logo and colours.
 */
export default async function CompanySignIn({ params }: { params: Promise<{ company: string }> }) {
  const slug = (await params).company.toLowerCase();
  const company = await load(slug);
  if (!company) notFound();
  if (await getSignedInUser()) redirect("/dashboard");

  const css = brandCss({ brandColor: company.brand_color, menuColor: company.menu_color });
  return (
    <div className="app-backdrop flex min-h-dvh flex-col px-6 py-8 sm:px-12">
      {css && <style dangerouslySetInnerHTML={{ __html: css }} />}
      <div className="flex justify-end">
        <ThemeToggle />
      </div>
      <div className="glass mx-auto my-auto w-full max-w-md rounded-[2rem] p-7 sm:p-9">
        <div className="mb-8 flex items-center gap-3">
          <CompanyMark name={company.name} logo={company.logo} className="size-14 rounded-2xl text-xl" />
          <p className="font-display text-xl font-semibold leading-tight">{company.name}</p>
        </div>
        <h1 className="font-display text-4xl font-semibold">Sign in</h1>
        <p className="mt-1.5 text-[15px] text-muted">Use the email and password your manager set up for you.</p>
        <LoginForm next="/dashboard" />
      </div>
      <p className="mt-6 flex items-center justify-center gap-1.5 text-xs text-muted">
        Powered by{" "}
        <Link href="/login" aria-label={appConfig.name} className="inline-flex text-ink">
          <BrandWordmark className="h-[11px]" />
        </Link>
      </p>
    </div>
  );
}
