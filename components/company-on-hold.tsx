import { Ban, Hourglass } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { appConfig } from "@/config/app";

/** Signed in, but the company is not in use: registered and waiting, turned down, or switched off. */
export function CompanyOnHold({ company }: { company: { name: string; status: "pending" | "active" | "suspended" | "rejected"; reason: string | null } }) {
  const waiting = company.status === "pending";
  const Icon = waiting ? Hourglass : Ban;
  return (
    <main className="app-backdrop grid min-h-dvh place-items-center p-6">
      <div className="glass w-full max-w-md rounded-3xl p-8 text-center">
        <BrandMark className="mx-auto size-14" />
        <span className={`mx-auto mt-6 grid size-12 place-items-center rounded-2xl ${waiting ? "bg-brand/12 text-brand" : "bg-warn/15 text-warn"}`}>
          <Icon className="size-6" aria-hidden="true" />
        </span>
        <h1 className="font-display mt-4 text-2xl font-semibold">
          {waiting ? "Waiting for approval" : company.status === "rejected" ? "Registration not approved" : "Account switched off"}
        </h1>
        <p className="mt-2 text-[15px] text-muted">
          {waiting
            ? `${company.name} is registered. ${appConfig.name} checks every new business before it goes live. Sign in again later: once you are approved, your shed opens here.`
            : company.status === "rejected"
              ? `The registration for ${company.name} was not approved.`
              : `${company.name} has been switched off on ${appConfig.name}. Your records are kept.`}
        </p>
        {!waiting && company.reason && <p className="mt-3 rounded-xl bg-surface-2 px-4 py-3 text-sm">{company.reason}</p>}
        {!waiting && <p className="mt-3 text-sm text-muted">To sort this out, contact {appConfig.maker}.</p>}
        <form action="/auth/signout" method="post" className="mt-6">
          <button type="submit" className="rounded-xl bg-brand px-4 py-2.5 text-sm font-medium text-brand-ink hover:bg-brand-strong">
            Sign out
          </button>
        </form>
      </div>
    </main>
  );
}
