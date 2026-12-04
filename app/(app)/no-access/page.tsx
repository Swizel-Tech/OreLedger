import type { Metadata } from "next";
import { LockKeyhole } from "lucide-react";
import { LinkButton } from "@/components/ui";
import { appConfig } from "@/config/app";

export const metadata: Metadata = { title: "Not switched on for you" };

export default function NoAccessPage() {
  return (
    <div className="glass mx-auto mt-10 max-w-lg rounded-3xl px-6 py-12 text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-warn/15 text-warn">
        <LockKeyhole className="size-7" aria-hidden="true" />
      </span>
      <h1 className="font-display mt-4 text-2xl font-semibold">This section is not switched on for you</h1>
      <p className="mx-auto mt-2 max-w-sm text-[15px] text-muted">
        Your account can open the sections in the menu. If you need this one for your work, ask the {appConfig.ownerLabel} to switch it on.
      </p>
      <LinkButton href="/dashboard" className="mt-6">
        Back to the dashboard
      </LinkButton>
    </div>
  );
}
