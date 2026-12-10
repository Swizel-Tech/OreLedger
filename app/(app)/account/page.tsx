import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui";
import { features } from "@/config/app";
import { getAccess } from "@/lib/access";
import { hasRecoveryCode } from "@/lib/recovery";
import { PasswordForm, RecoveryForm } from "./password-form";

export const metadata: Metadata = { title: "My account" };

export default async function AccountPage() {
  const access = await getAccess();
  if (!access) redirect("/login");
  const recoverySet = await hasRecoveryCode(access.userId);

  return (
    <>
      <PageHeader title="My account" description={access.email ?? undefined} />
      {recoverySet === false && (
        <p role="status" className="mb-6 max-w-xl rounded-2xl border border-warn/40 bg-warn/10 p-4 text-[15px] font-medium">
          You have not set a recovery code yet. Set one below so you can get back in if you forget your password.
        </p>
      )}
      <div className="glass mb-6 max-w-xl rounded-2xl p-5">
        <p className="text-sm text-muted">Signed in as</p>
        <p className="font-display mt-0.5 text-xl font-semibold">{access.fullName ?? access.email}</p>
        <p className="mt-3 text-sm text-muted">You can open</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {access.isManager ? (
            <Badge tone="ok">Everything</Badge>
          ) : (
            features.filter((f) => access.allowed.includes(f.key)).map((f) => (
              <Badge key={f.key} tone="brand">
                {f.label}
              </Badge>
            ))
          )}
        </div>
      </div>
      <PasswordForm />
      <RecoveryForm isSet={recoverySet} />
    </>
  );
}
