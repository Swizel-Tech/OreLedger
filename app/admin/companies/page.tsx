import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Badge, Card, EmptyState, LoadProblem } from "@/components/ui";
import { requireFeature } from "@/lib/access";
import { ago, statusLabels, type CompanyRow } from "@/lib/platform";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";
import { CompanyActions } from "../company-actions";

export const metadata: Metadata = { title: "Companies" };

function CompanyCard({ c, own }: { c: CompanyRow; own: boolean }) {
  const label = statusLabels[c.status];
  return (
    <li className="glass glass-lit flex flex-col rounded-2xl p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display text-lg font-semibold">
            <Link href={`/admin/companies/${c.id}`} className="underline-offset-2 hover:underline">
              {c.name}
            </Link>
          </h3>
          <p className="text-xs text-muted">
            Registered {formatDate(c.created_at)} · {Number(c.people)} {Number(c.people) === 1 ? "person" : "people"}
            {c.status === "active" ? ` · last used ${ago(c.last_activity)}` : ""}
          </p>
        </div>
        <span className="flex flex-wrap gap-1.5">
          {Number(c.unread) > 0 && <Badge tone="plum">{Number(c.unread)} new</Badge>}
          <Badge tone={label.tone}>{label.text}</Badge>
        </span>
      </div>
      <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {(c.contact_name ?? c.owner_name) && (
          <div>
            <dt className="text-xs text-muted">Owner</dt>
            <dd>{c.contact_name ?? c.owner_name}</dd>
          </div>
        )}
        {c.contact_phone && (
          <div>
            <dt className="text-xs text-muted">Phone</dt>
            <dd>
              <a href={`tel:${c.contact_phone}`} className="text-brand underline-offset-2 hover:underline">
                {c.contact_phone}
              </a>
            </dd>
          </div>
        )}
        {c.shed_address && (
          <div className="sm:col-span-2">
            <dt className="text-xs text-muted">Shed</dt>
            <dd>{c.shed_address}</dd>
          </div>
        )}
        {c.notes && c.status === "pending" && (
          <div className="sm:col-span-2">
            <dt className="text-xs text-muted">What they told us</dt>
            <dd>{c.notes}</dd>
          </div>
        )}
        {c.status_reason && (
          <div className="sm:col-span-2">
            <dt className="text-xs text-muted">Reason given</dt>
            <dd>{c.status_reason}</dd>
          </div>
        )}
      </dl>
      <div className="mt-auto flex flex-wrap items-end justify-between gap-3 border-t border-line/70 pt-4">
        <CompanyActions id={c.id} name={c.name} status={c.status} own={own} />
        <Link href={`/admin/companies/${c.id}`} className="text-sm font-semibold text-brand underline-offset-2 hover:underline">
          Open
        </Link>
      </div>
    </li>
  );
}

export default async function CompaniesPage() {
  const access = await requireFeature("platform");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("platform_overview");
  if (error) {
    return (
      <>
        <PageHeader title="Companies" />
        <LoadProblem error={error} what="companies" />
      </>
    );
  }
  const companies = (data ?? []) as CompanyRow[];
  const waiting = companies.filter((c) => c.status === "pending");
  const rest = companies.filter((c) => c.status !== "pending");

  return (
    <>
      <PageHeader title="Companies" description="Every business on the platform. New registrations wait here until you approve them." />
      <section aria-labelledby="waiting-title">
        <h2 id="waiting-title" className="font-display mb-3 text-lg font-semibold">
          Waiting for approval{waiting.length > 0 ? ` (${waiting.length})` : ""}
        </h2>
        {waiting.length === 0 ? (
          <Card>
            <EmptyState title="Nobody is waiting">New registrations show here.</EmptyState>
          </Card>
        ) : (
          <ul className="grid gap-4 lg:grid-cols-2">
            {waiting.map((c) => (
              <CompanyCard key={c.id} c={c} own={false} />
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="all-title" className="mt-8">
        <h2 id="all-title" className="font-display mb-3 text-lg font-semibold">
          All companies ({rest.length})
        </h2>
        <ul className="grid gap-4 lg:grid-cols-2">
          {rest.map((c) => (
            <CompanyCard key={c.id} c={c} own={c.id === access.companyId} />
          ))}
        </ul>
      </section>
    </>
  );
}
