import type { Metadata } from "next";
import { CalendarDays, Receipt, Tags, Wallet } from "lucide-react";
import { ListSearch } from "@/components/list-search";
import { PageHeader } from "@/components/page-header";
import { Button, Card, EmptyState, LoadProblem, StatCard } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { methodLabels, type Expense } from "@/lib/types";
import { formatDate, formatMoney, todayISO } from "@/lib/utils";
import { voidExpense } from "./actions";
import { ExpenseForm } from "./expense-form";

export const metadata: Metadata = { title: "Expenses" };

export default async function ExpensesPage() {
  const supabase = await createClient();
  const today = todayISO();
  const monthStart = `${today.slice(0, 7)}-01`;
  const [expRes, lotsRes] = await Promise.all([
    supabase.from("expenses").select("*, lot:lots(lot_no)").is("voided_at", null).order("expense_date", { ascending: false }).order("created_at", { ascending: false }).limit(500),
    supabase.from("lots").select("id, lot_no").is("voided_at", null).order("created_at", { ascending: false }).limit(30),
  ]);
  const header = <PageHeader title="Expenses" description="Running costs of the shed: fuel, power, repairs, transport and the rest." />;
  if (expRes.error) {
    return (
      <>
        {header}
        <LoadProblem error={expRes.error} what="expenses" />
      </>
    );
  }

  const all = (expRes.data ?? []) as (Expense & { lot: { lot_no: string } | null })[];
  const month = all.filter((x) => x.expense_date >= monthStart);
  const monthTotal = month.reduce((sum, x) => sum + Number(x.amount), 0);
  const todayTotal = all.filter((x) => x.expense_date === today).reduce((sum, x) => sum + Number(x.amount), 0);
  const byCategory = new Map<string, number>();
  for (const x of month) byCategory.set(x.category, (byCategory.get(x.category) ?? 0) + Number(x.amount));
  const top = [...byCategory.entries()].sort((a, b) => b[1] - a[1])[0];

  return (
    <>
      {header}

      <div className="mb-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Wallet} tone="danger" label="Spent this month" value={formatMoney(monthTotal)} hint={`${month.length} ${month.length === 1 ? "expense" : "expenses"}`} />
        <StatCard icon={CalendarDays} tone="copper" label="Spent today" value={formatMoney(todayTotal)} hint={formatDate(today)} />
        <StatCard icon={Tags} tone="brass" label="Biggest cost this month" value={top ? formatMoney(top[1]) : formatMoney(0)} hint={top ? top[0] : "Nothing recorded yet"} />
        <StatCard icon={Receipt} tone="slate" label="Kinds of expense this month" value={String(byCategory.size)} hint="See Reports for any dates" href="/reports" />
      </div>

      <div className="flex flex-col gap-6">
        <ExpenseForm today={today} lots={(lotsRes.data ?? []) as { id: string; lot_no: string }[]} />

        <div>
          <ListSearch placeholder="Search by kind, who was paid, details, date or amount" />
          <Card title="Expenses recorded">
            {all.length === 0 ? (
              <EmptyState title="No expenses yet">
                <span className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-danger/10 text-danger">
                  <Receipt className="size-6" aria-hidden="true" />
                </span>
                Record each cost with the form on this page as it is paid.
              </EmptyState>
            ) : (
              <ul className="divide-y divide-line">
                {all.map((x) => (
                  <li key={x.id} data-row className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold">{x.category}</p>
                      <p className="truncate text-xs text-muted">
                        {formatDate(x.expense_date)}
                        {x.paid_to ? `, paid to ${x.paid_to}` : ""}
                        {x.method ? `, ${methodLabels[x.method] ?? "Other"}` : ""}
                        {x.reference ? `, ref ${x.reference}` : ""}
                        {x.lot ? `, lot ${x.lot.lot_no}` : ""}
                        {x.description ? `. ${x.description}` : ""}
                      </p>
                    </div>
                    <span className="font-display tabular whitespace-nowrap text-lg font-semibold">{formatMoney(Number(x.amount))}</span>
                    <form action={voidExpense.bind(null, x.id)}>
                      <Button type="submit" variant="danger" small title="Remove this expense (kept in the audit log)">
                        Remove
                      </Button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
