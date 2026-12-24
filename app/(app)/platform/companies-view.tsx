import { PageHeader } from "@/components/page-header";
import { Badge, Card, EmptyState } from "@/components/ui";
import { formatDate } from "@/lib/utils";
import { CompanyActions } from "./company-actions";

type Status = "pending" | "active" | "suspended" | "rejected";
export type Company = {
  id: string;
  name: string;
  status: Status;
  status_reason: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  shed_address: string | null;
  notes: string | null;
  created_at: string;
  decided_at: string | null;
  people: number;
};

const labels: Record<Status, { text: string; tone: "warn" | "ok" | "danger" | "neutral" }> = {
  pending: { text: "Waiting for approval", tone: "warn" },
  active: { text: "Active", tone: "ok" },
  suspended: { text: "Switched off", tone: "danger" },
  rejected: { text: "Rejected", tone: "neutral" },
};

function CompanyCard({ c, own }: { c: Company; own: boolean }) {
  const label = labels[c.status];
  return (
    <li className="glass glass-lit rounded-2xl p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display text-lg font-semibold">{c.name}</h3>
          <p className="text-xs text-muted">
            Registered {formatDate(c.created_at)} · {c.people} {Number(c.people) === 1 ? "person" : "people"}
          </p>
        </div>
        <Badge tone={label.tone}>{label.text}</Badge>
      </div>
      <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {c.contact_name && (
          <div>
            <dt className="text-xs text-muted">Registered by</dt>
            <dd>{c.contact_name}</dd>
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
        {c.contact_email && (
          <div className="min-w-0">
            <dt className="text-xs text-muted">Email</dt>
            <dd className="truncate">{c.contact_email}</dd>
          </div>
        )}
        {c.shed_address && (
          <div>
            <dt className="text-xs text-muted">Shed</dt>
            <dd>{c.shed_address}</dd>
          </div>
        )}
        {c.notes && (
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
      <div className="mt-4 border-t border-line/70 pt-4">
        <CompanyActions id={c.id} name={c.name} status={c.status} own={own} />
      </div>
    </li>
  );
}

/** Every company on the platform, with the ones waiting for approval first. */
export function CompaniesView({ companies, ownCompanyId }: { companies: Company[]; ownCompanyId: string | null }) {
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
            <CompanyCard key={c.id} c={c} own={c.id === ownCompanyId} />
          ))}
        </ul>
      </section>
    </>
  );
}
