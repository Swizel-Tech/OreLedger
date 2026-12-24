import type { Metadata } from "next";
import { MessageForm, MessageThread, type Message } from "@/components/message-thread";
import { PageHeader } from "@/components/page-header";
import { Card, LoadProblem } from "@/components/ui";
import { appConfig } from "@/config/app";
import { requireFeature } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import { sendSupportMessage } from "./actions";

export const metadata: Metadata = { title: "Help & support" };

export default async function SupportPage() {
  const access = await requireFeature("manager");
  const supabase = await createClient();
  const description = `Write to the ${appConfig.name} team about a problem, a question or something you need. They reply here.`;

  if (!access.companyId) {
    return (
      <>
        <PageHeader title="Help & support" description={description} />
        <LoadProblem error={{ message: "schema cache" }} what="messages" />
      </>
    );
  }
  // Opening the page counts as reading the replies.
  await supabase.from("support_messages").update({ read_at: new Date().toISOString() }).eq("company_id", access.companyId).eq("from_platform", true).is("read_at", null);
  const { data, error } = await supabase.from("support_messages").select("id, from_platform, author_name, body, created_at, read_at").eq("company_id", access.companyId).order("created_at");

  return (
    <>
      <PageHeader title="Help & support" description={description} />
      {error ? (
        <LoadProblem error={error} what="messages" />
      ) : (
        <Card title={`Messages with ${appConfig.name}`} description="Only your owner and admins see this conversation." className="max-w-3xl">
          <MessageThread messages={(data ?? []) as Message[]} side="company" otherName={appConfig.name} />
          <MessageForm action={sendSupportMessage} placeholder="What do you need help with?" />
        </Card>
      )}
    </>
  );
}
