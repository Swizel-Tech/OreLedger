import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExternalLink, Mail, MessageCircle, Phone } from "lucide-react";
import { MessageForm, MessageThread, type Message } from "@/components/message-thread";
import { PageHeader } from "@/components/page-header";
import { Badge, Card, buttonClass } from "@/components/ui";
import { requireFeature } from "@/lib/access";
import { ago, statusLabels, whatsappNumber, type CompanyRow } from "@/lib/platform";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";
import { sendPlatformMessage } from "../../actions";
import { CompanyActions } from "../../company-actions";

export const metadata: Metadata = { title: "Company" };

function Count({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl border border-line/70 bg-surface/60 px-4 py-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="font-display tabular text-2xl font-semibold leading-tight">{typeof value === "number" ? value.toLocaleString("en-NG") : value}</p>
    </div>
  );
}

export default async function CompanyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const access = await requireFeature("platform");
  const supabase = await createClient();
  const { data } = await supabase.rpc("platform_overview");
  const c = ((data ?? []) as CompanyRow[]).find((row) => row.id === id);
  if (!c) notFound();

  // Opening the page counts as reading what the company wrote.
  await supabase.from("support_messages").update({ read_at: new Date().toISOString() }).eq("company_id", id).eq("from_platform", false).is("read_at", null);
  const thread = await supabase.from("support_messages").select("id, from_platform, author_name, body, created_at, read_at").eq("company_id", id).order("created_at");
  const messages = (thread.data ?? []) as Message[];

  const label = statusLabels[c.status];
  const email = c.contact_email ?? c.owner_email;
  const whatsapp = whatsappNumber(c.contact_phone);

  return (
    <>
      <PageHeader
        title={c.name}
        description={`Registered ${formatDate(c.created_at)}${c.status === "active" ? ` · last used ${ago(c.last_activity)}` : ""}`}
        back={{ href: "/admin/companies", label: "Companies" }}
        actions={<Badge tone={label.tone}>{label.text}</Badge>}
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        <div className="space-y-6">
          <Card title="Contact" description="The person who runs this company's account">
            <div className="space-y-3 p-5 text-sm">
              <p>
                <span className="font-semibold">{c.contact_name ?? c.owner_name ?? "Owner"}</span>
                {c.shed_address && <span className="block text-muted">{c.shed_address}</span>}
              </p>
              <div className="flex flex-wrap gap-2">
                {c.contact_phone && (
                  <a href={`tel:${c.contact_phone}`} className={buttonClass("secondary", true)}>
                    <Phone className="size-3.5" aria-hidden="true" /> Call {c.contact_phone}
                  </a>
                )}
                {whatsapp && (
                  <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noreferrer" className={buttonClass("secondary", true)}>
                    <MessageCircle className="size-3.5" aria-hidden="true" /> WhatsApp
                  </a>
                )}
                {email && (
                  <a href={`mailto:${email}`} className={buttonClass("secondary", true)}>
                    <Mail className="size-3.5" aria-hidden="true" /> {email}
                  </a>
                )}
              </div>
              {c.notes && (
                <p className="rounded-xl bg-surface-2 px-4 py-3">
                  <span className="block text-xs text-muted">What they told us when registering</span>
                  {c.notes}
                </p>
              )}
              {c.status === "active" && (
                <p className="text-muted">
                  Their sign-in page:{" "}
                  <a href={`/${c.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-brand underline-offset-2 hover:underline">
                    /{c.slug} <ExternalLink className="size-3.5" aria-hidden="true" />
                  </a>
                </p>
              )}
            </div>
          </Card>

          <Card title="How much they use it" description="Counts only. Their amounts, customers and stock are theirs to see.">
            <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-3">
              <Count label="People" value={`${Number(c.people_active)} of ${Number(c.people)}`} />
              <Count label="Changes, 7 days" value={Number(c.changes_7d)} />
              <Count label="Changes, 30 days" value={Number(c.changes_30d)} />
              <Count label="Deliveries" value={Number(c.deliveries)} />
              <Count label="Invoices" value={Number(c.invoices)} />
              <Count label="Payments" value={Number(c.payments)} />
              <Count label="Sales" value={Number(c.sales)} />
              <Count label="Contacts" value={Number(c.contacts)} />
              <Count label="Own logo" value={c.has_logo ? "Yes" : "Not yet"} />
            </div>
          </Card>

          <Card title="Status">
            <div className="space-y-3 p-5 text-sm">
              {c.status_reason && (
                <p>
                  <span className="block text-xs text-muted">Reason given</span>
                  {c.status_reason}
                </p>
              )}
              <CompanyActions id={c.id} name={c.name} status={c.status} own={c.id === access.companyId} />
            </div>
          </Card>
        </div>

        <Card id="messages" title="Messages" description={`Between Mineralserv and ${c.name}. Their owner and admins see these under Help & support.`}>
          <MessageThread messages={messages} side="platform" otherName={c.name} />
          <MessageForm action={sendPlatformMessage} company={c.id} placeholder={`Write to ${c.contact_name ?? c.name}…`} />
        </Card>
      </div>
    </>
  );
}
