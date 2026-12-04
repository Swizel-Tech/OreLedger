import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { StaffForm } from "../../forms";

export const metadata: Metadata = { title: "Add staff" };

export default function NewStaffPage() {
  return (
    <>
      <PageHeader back={{ href: "/payroll", label: "Salaries & wages" }} title="Add staff" description="A permanent member of staff on a monthly salary." />
      <StaffForm />
    </>
  );
}
