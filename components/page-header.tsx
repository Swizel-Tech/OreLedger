import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";

export function PageHeader({
  title,
  description,
  actions,
  back,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  /** Where the back arrow goes, e.g. { href: "/lots", label: "Goods in" }. */
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        {back && (
          <Link
            // On phones the top bar carries the back arrow, so this one is for larger screens.
            href={back.href}
            className="mb-3 hidden items-center lg:inline-flex gap-1.5 glass rounded-full py-1.5 pl-2.5 pr-3.5 text-sm font-medium text-muted transition hover:border-brand/50 hover:text-ink"
          >
            <ArrowLeft className="size-4" aria-hidden="true" /> {back.label}
          </Link>
        )}
        <h1 className="font-display text-[2rem] font-semibold leading-tight sm:text-4xl">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-[15px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-start gap-2">{actions}</div>}
    </div>
  );
}
