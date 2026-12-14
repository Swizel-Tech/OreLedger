import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Badge, Card, EmptyState, td, th } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { statusLabels, type Lot, type Party } from "@/lib/types";
import { formatDate, formatKg } from "@/lib/utils";
import { canUse, getAccess } from "@/lib/access";
import { contactUses } from "@/lib/contacts";
import { PartyForm } from "../party-form";
import { PartyManage } from "../party-manage";

export const metadata: Metadata = { title: "Contact" };

export default async function PartyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: party }, { data: lots }, uses, access] = await Promise.all([
    supabase.from("parties").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("lots")
      .select("id, lot_no, arrival_date, net_kg, status")
      .eq("customer_id", id)
      .order("arrival_date", { ascending: false })
      .limit(50),
    contactUses(id),
    getAccess(),
  ]);
  if (!party) notFound();
  const history = (lots ?? []) as Pick<Lot, "id" | "lot_no" | "arrival_date" | "net_kg" | "status">[];

  return (
    <>
      <PageHeader back={{ href: "/parties", label: "Customers & contacts" }} title={(party as Party).name} description="Edit this contact's details." />
      <PartyForm party={party as Party} />

      <h2 className="font-display mb-3 mt-8 text-lg font-semibold">Remove this contact</h2>
      <PartyManage id={id} name={(party as Party).name} active={(party as Party).is_active} uses={uses} canDelete={canUse(access, "manager")} />

      <Card title="Goods brought in" className="mt-8 max-w-3xl">
        {history.length === 0 ? (
          <EmptyState title="No goods from this contact yet" />
        ) : (
          <table className="w-full">
            <thead className="border-b border-line">
              <tr>
                <th className={th}>Reference</th>
                <th className={th}>Date</th>
                <th className={th}>Net weight</th>
                <th className={th}>Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {history.map((l) => (
                <tr key={l.id}>
                  <td className={td}>
                    <Link href={`/lots/${l.id}`} className="font-medium text-brand hover:underline">
                      {l.lot_no}
                    </Link>
                  </td>
                  <td className={td}>{formatDate(l.arrival_date)}</td>
                  <td className={`${td} tabular`}>{formatKg(l.net_kg)}</td>
                  <td className={td}>
                    <Badge>{statusLabels[l.status]}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
