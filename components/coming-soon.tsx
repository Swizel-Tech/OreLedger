import { Hammer } from "lucide-react";
import { PageHeader } from "@/components/page-header";

/** Placeholder for modules that are scheduled in a later build phase (see docs/PLAN.md). */
export function ComingSoon({
  title,
  description,
  phase,
  features,
}: {
  title: string;
  description: string;
  phase: number;
  features: string[];
}) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <section className="rounded-xl border border-dashed border-line bg-surface p-6">
        <div className="flex items-center gap-2 text-sm font-medium text-accent">
          <Hammer className="size-4" aria-hidden="true" />
          Arrives in Phase {phase}
        </div>
        <ul className="mt-4 grid gap-2 text-sm text-muted sm:grid-cols-2">
          {features.map((f) => (
            <li key={f} className="flex gap-2">
              <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-line" />
              {f}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
