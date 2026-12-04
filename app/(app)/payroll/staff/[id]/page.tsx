import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Badge, Button, Card, EmptyState } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { methodLabels, salaryKindLabels, type SalaryPayment, type Staff } from "@/lib/types";
import { formatDate, formatMoney, todayISO } from "@/lib/utils";
import { voidSalaryPayment } from "../../actions";
import { SalaryForm, StaffForm } from "../../forms";

export const metadata: Metadata = { title: "Staff pay" };

const monthLabel = (period: string) => new Intl.DateTimeFormat("en-NG", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${period}T00:00:00Z`));

export default async function StaffPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [staffRes, payRes] = await Promise.all([
    supabase.from("staff").select("*").eq("id", id).maybeSingle(),
    supabase.from("salary_payments").select("*").eq("staff_id", id).is("voided_at", null).order("period", { ascending: false }).order("payment_date", { ascending: false }),
  ]);
  if (!staffRes.data) notFound();
  const staff = staffRes.data as Staff;
  const pays = (payRes.data ?? []) as SalaryPayment[];

  const today = todayISO();
  const thisMonth = `${today.slice(0, 7)}-01`;
  const salary = Number(staff.monthly_salary);
  const paidThisMonth = pays.filter((p) => p.period === thisMonth && p.kind !== "bonus").reduce((sum, p) => sum + Number(p.amount), 0);
  const owed = Math.max(0, Math.round((salary - paidThisMonth) * 100) / 100);
  const yearTotal = pays.filter((p) => p.period.slice(0, 4) === today.slice(0, 4)).reduce((sum, p) => sum + Number(p.amount), 0);

  return (
    <>
      <PageHeader back={{ href: "/payroll", label: "Salaries & wages" }} title={staff.full_name} description={`${staff.job_title ?? "Staff"}, ${formatMoney(salary)} a month`} />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="glass rounded-2xl p-4">
              <p className="text-xs text-muted">Paid for {monthLabel(thisMonth)}</p>
              <p className="font-display tabular mt-1 text-2xl font-semibold">{formatMoney(paidThisMonth)}</p>
            </div>
            <div className="glass rounded-2xl p-4">
              <p className="text-xs text-muted">Still to pay this month</p>
              <p className={`font-display tabular mt-1 text-2xl font-semibold ${owed > 0 ? "text-warn" : "text-ok"}`}>{owed > 0 ? formatMoney(owed) : "Nothing"}</p>
            </div>
            <div className="glass rounded-2xl p-4">
              <p className="text-xs text-muted">Paid in {today.slice(0, 4)}</p>
              <p className="font-display tabular mt-1 text-2xl font-semibold">{formatMoney(yearTotal)}</p>
            </div>
          </div>

          <Card title="Pay history">
            {pays.length === 0 ? (
              <EmptyState title="No pay recorded yet">Record the salary for this month with the form on this page.</EmptyState>
            ) : (
              <ul className="divide-y divide-line">
                {pays.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
                        <span className="tabular">{formatMoney(Number(p.amount))}</span>
                        <Badge tone={p.kind === "salary" ? "brand" : p.kind === "advance" ? "warn" : "plum"}>{salaryKindLabels[p.kind]}</Badge>
                      </p>
                      <p className="truncate text-xs text-muted">
                        For {monthLabel(p.period)}. Paid {formatDate(p.payment_date)}, {methodLabels[p.method] ?? "Other"}
                        {p.reference ? `, ref ${p.reference}` : ""}
                      </p>
                    </div>
                    <form action={voidSalaryPayment.bind(null, p.id)}>
                      <Button type="submit" variant="danger" small title="Remove this entry (kept in the audit log)">
                        Remove
                      </Button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <details className="group">
            <summary className="cursor-pointer text-sm font-medium text-brand">Edit details</summary>
            <div className="mt-4">
              <StaffForm staff={staff} />
            </div>
          </details>
        </div>

        <Card title="Record pay" description={staff.active ? undefined : "This person has left."}>
          <SalaryForm staffId={staff.id} today={today} salary={salary} owedThisMonth={owed} />
        </Card>
      </div>
    </>
  );
}
