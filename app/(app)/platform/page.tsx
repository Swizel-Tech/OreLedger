import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { LoadProblem } from "@/components/ui";
import { requireFeature } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import { CompaniesView, type Company } from "./companies-view";

export const metadata: Metadata = { title: "Companies" };

export default async function PlatformPage() {
  const access = await requireFeature("platform");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("platform_companies");
  if (error) {
    return (
      <>
        <PageHeader title="Companies" />
        <LoadProblem error={error} what="companies" />
      </>
    );
  }
  return <CompaniesView companies={(data ?? []) as Company[]} ownCompanyId={access.companyId} />;
}
