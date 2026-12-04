import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { requireFeature } from "@/lib/access";
import { adminConfigured } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { MemberForm, PasswordReset, type Member } from "../member-form";

export const metadata: Metadata = { title: "Access" };

export default async function MemberPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireFeature("manager");
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("app_users").select("user_id, full_name, email, role, permissions, active").eq("user_id", id).maybeSingle();
  if (!data) notFound();
  const member = data as Member;
  const canReset = adminConfigured() && member.user_id !== me.userId && (member.role === "staff" || me.isOwner);

  return (
    <>
      <PageHeader back={{ href: "/team", label: "Team" }} title={member.full_name} description="Change what this person can open, or switch the account off." />
      <div className="flex flex-col gap-6">
        <MemberForm member={member} viewerIsOwner={me.isOwner} isSelf={member.user_id === me.userId} />
        {canReset && <PasswordReset userId={member.user_id} />}
      </div>
    </>
  );
}
