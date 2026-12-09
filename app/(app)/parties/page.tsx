import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { ListSearch } from "@/components/list-search";
import { PageHeader } from "@/components/page-header";
import { Badge, Card, EmptyState, ErrorNote, LinkButton, td, th } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { roleLabels, roleTone, type Party, type PartyRole } from "@/lib/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Customers & contacts" };

const filters: { key: PartyRole | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "customer", label: "Customers" },
  { key: "supplier", label: "Suppliers" },
  { key: "buyer", label: "Buyers" },
  { key: "investor", label: "Investors" },
];

export default async function PartiesPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  const { role } = await searchParams;
  const active = filters.find((f) => f.key === role)?.key ?? "all";

  const supabase = await createClient();
  let query = supabase.from("parties").select("*").order("name");
  if (active !== "all") query = query.contains("roles", [active]);
  const { data, error } = await query;
  const parties = (data ?? []) as Party[];

  return (
    <>
      <PageHeader
        title="Customers & contacts"
        description="Everyone the shed deals with: customers who bring ore, suppliers, buyers and investors."
        actions={
          <LinkButton href="/parties/new">
            <Plus className="size-4" aria-hidden="true" /> Add contact
          </LinkButton>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {filters.map((f) => (
          <Link
            key={f.key}
            href={f.key === "all" ? "/parties" : `/parties?role=${f.key}`}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium",
              active === f.key ? "border-brand bg-brand text-brand-ink" : "border-line text-muted hover:text-ink",
            )}
          >
            {f.label}
          </Link>
        ))}
      </div>

      <ListSearch placeholder="Search by name, phone, email or role" />

      {error ? (
        <ErrorNote>Could not load contacts: {error.message}</ErrorNote>
      ) : (
        <Card>
          {parties.length === 0 ? (
            <EmptyState title="No contacts yet">Add the first customer to start recording goods in.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-line">
                  <tr>
                    <th className={th}>Name</th>
                    <th className={th}>Roles</th>
                    <th className={th}>Phone</th>
                    <th className={th}>Email</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {parties.map((p) => (
                    <tr key={p.id} data-row className={cn(!p.is_active && "opacity-60")}>
                      <td className={td}>
                        <Link href={`/parties/${p.id}`} className="font-medium text-brand hover:underline">
                          {p.name}
                        </Link>
                        {!p.is_active && <span className="ml-2 text-xs text-muted">(inactive)</span>}
                      </td>
                      <td className={td}>
                        <span className="flex flex-wrap gap-1">
                          {p.roles.map((r) => (
                            <Badge key={r} tone={roleTone[r]}>
                              {roleLabels[r]}
                            </Badge>
                          ))}
                        </span>
                      </td>
                      <td className={td}>{p.phone ?? "—"}</td>
                      <td className={td}>{p.email ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </>
  );
}
