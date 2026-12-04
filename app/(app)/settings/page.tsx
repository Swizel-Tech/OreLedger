import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { emailConfigured } from "@/lib/email";
import { createClient } from "@/lib/supabase/server";
import { SettingsForm, type SettingsValues } from "./settings-form";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("settings").select("*").maybeSingle();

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
        <SettingsForm initial={data as SettingsValues} emailReady={emailConfigured()} />
      )}
    </>
  );
}
