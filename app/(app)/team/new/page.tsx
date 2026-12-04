import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { requireFeature } from "@/lib/access";
import { MemberForm } from "../member-form";

export const metadata: Metadata = { title: "Add a person" };

export default async function NewMemberPage() {
  const me = await requireFeature("manager");
  return (
    <>
      <PageHeader back={{ href: "/team", label: "Team" }} title="Add a person" description="Create their sign-in and choose what they can open." />
      <MemberForm viewerIsOwner={me.isOwner} />
    </>
  );
}
