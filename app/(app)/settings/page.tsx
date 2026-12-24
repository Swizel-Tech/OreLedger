import type { Metadata } from "next";
import { headers } from "next/headers";
import { DatabaseBackup } from "lucide-react";
import { DownloadButton } from "@/components/download-button";
import { PageHeader } from "@/components/page-header";
import { buttonClass } from "@/components/ui";
import { getAccess } from "@/lib/access";
import { todayISO } from "@/lib/utils";
import { createClient } from "@/lib/supabase/server";
import { BrandForm } from "./brand-form";
import { SettingsForm, type SettingsValues } from "./settings-form";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("settings").select("*").maybeSingle();
  const access = await getAccess();
  // The company's own sign-in address, e.g. https://…/wendish. Missing until the companies database update has been run.
  const link = access?.companyId ? (await supabase.from("companies").select("slug").eq("id", access.companyId).maybeSingle()).data : null;
  const host = (await headers()).get("host");

  return (
    <>
      <PageHeader
        title="Settings"
        description="Business details printed on invoices, and the rules the system checks against."
      />
      {error || !data ? (
        <p role="alert" className="rounded-lg border border-warn/40 bg-warn/10 p-4 text-sm text-warn">
          Settings can&apos;t be loaded yet. Finish the setup checklist on the dashboard first.
        </p>
      ) : (
        <>
          {link?.slug && (
            <p className="glass mb-6 max-w-3xl rounded-2xl px-5 py-4 text-sm">
              <span className="font-semibold">Your own sign-in page:</span>{" "}
              <a href={`/${link.slug}`} target="_blank" rel="noreferrer" className="font-medium text-brand underline-offset-2 hover:underline">
                {host ? `${host}/${link.slug}` : `/${link.slug}`}
              </a>
              <span className="mt-1 block text-muted">Give this link to your team. It shows your logo and colours before they sign in.</span>
            </p>
          )}
          {"brand_color" in data && (
            <BrandForm name={(data.business_name as string) ?? ""} logo={(data.brand_logo as string | null) ?? null} brandColor={(data.brand_color as string | null) ?? null} menuColor={(data.menu_color as string | null) ?? null} />
          )}
          <SettingsForm initial={{ invest_fixed_rate_min: 30, invest_fixed_rate_pa: 40, invest_flexible_rate_pa: null, invest_wht_pct: 10, ...(data as Partial<SettingsValues>) } as SettingsValues} />
        </>
      )}

      {access?.isManager && (
        <div className="glass mt-8 flex max-w-3xl flex-wrap items-center gap-4 rounded-2xl p-5">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-leaf/15 text-ok">
            <DatabaseBackup className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold">Backup</p>
            <p className="text-sm text-muted">
              One file holding every record: goods in, stock, invoices, payments, expenses, salaries, investors and contacts. Download one every week and keep it somewhere safe, such as
              Google Drive.
            </p>
          </div>
          <DownloadButton href="/settings/backup" filename={`backup-${todayISO()}.json`} mime="application/json" className={buttonClass("primary")}>
            Download backup
          </DownloadButton>
        </div>
      )}
    </>
  );
}
