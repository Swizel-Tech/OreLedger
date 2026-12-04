import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { PartyForm } from "../party-form";

export const metadata: Metadata = { title: "Add contact" };

export default function NewPartyPage() {
  return (
    <>
      <PageHeader back={{ href: "/parties", label: "Customers & contacts" }} title="Add contact" description="A customer, supplier, buyer or investor." />
      <PartyForm />
    </>
  );
}
