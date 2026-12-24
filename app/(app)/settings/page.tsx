import type { Metadata } from "next";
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
