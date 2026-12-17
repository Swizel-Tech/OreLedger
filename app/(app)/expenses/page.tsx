import type { Metadata } from "next";
import { CalendarDays, Receipt, RotateCcw, Tags, Wallet } from "lucide-react";
import { ConfirmRemove } from "@/components/confirm-remove";
import { ListSearch } from "@/components/list-search";
import { PageHeader } from "@/components/page-header";
import { Button, Card, EmptyState, LoadProblem, StatCard } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { methodLabels, type Expense } from "@/lib/types";
import { formatDate, formatMoney, todayISO } from "@/lib/utils";
import { restoreExpense, voidExpense } from "./actions";
import { ExpenseForm } from "./expense-form";

export const metadata: Metadata = { title: "Expenses" };

export default async function ExpensesPage() {
  const supabase = await createClient();
  const today = todayISO();
  const monthStart = `${today.slice(0, 7)}-01`;
  const [expRes, lotsRes, removedRes] = await Promise.all([
    supabase.from("expenses").select("*, lot:lots(lot_no, source)").is("voided_at", null).order("expense_date", { ascending: false }).order("created_at", { ascending: false }).limit(1000),
    supabase.from("lots").select("id, lot_no").is("voided_at", null).order("created_at", { ascending: false }).limit(30),
    supabase.from("expenses").select("*, lot:lots(lot_no, source)").not("voided_at", "is", null).order("voided_at", { ascending: false }).limit(50),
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

  type Row = Expense & { lot: { lot_no: string; source: string } | null; voided_at?: string | null };
  const all = (expRes.data ?? []) as Row[];
  const removed = (removedRes.data ?? []) as Row[];
  const sum = (rows: Row[]) => rows.reduce((total, x) => total + Number(x.amount), 0);
  const month = all.filter((x) => x.expense_date >= monthStart);
  const onGoods = all.filter((x) => x.lot?.source === "own_purchase");
  const byCategory = new Map<string, number>();
  for (const x of all) byCategory.set(x.category, (byCategory.get(x.category) ?? 0) + Number(x.amount));
  const top = [...byCategory.entries()].sort((a, b) => b[1] - a[1])[0];

  return (
    <>
      {header}

      <div className="mb-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Wallet} tone="danger" label="All expenses recorded" value={formatMoney(sum(all))} hint={`${all.length} ${all.length === 1 ? "expense" : "expenses"}`} href="#list" />
        <StatCard icon={CalendarDays} tone="copper" label="Spent this month" value={formatMoney(sum(month))} hint={month.length ? `${month.length} ${month.length === 1 ? "expense" : "expenses"}` : "Nothing dated this month"} href="#list" />
        <StatCard icon={Tags} tone="brass" label="Biggest kind of cost" value={top ? formatMoney(top[1]) : formatMoney(0)} hint={top ? top[0] : "Nothing recorded yet"} href="#list" />
        <StatCard icon={Receipt} tone="slate" label="Costs on goods bought" value={formatMoney(sum(onGoods))} hint="Transport, levies and loading on purchases" href="/purchases" />
      </div>

      <div className="flex flex-col gap-6">
        <ExpenseForm today={today} lots={(lotsRes.data ?? []) as { id: string; lot_no: string }[]} />

        <div>
          <ListSearch placeholder="Search by kind, who was paid, details, date or amount" />
          <Card id="list" title="Expenses recorded">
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
                        {x.lot ? `, for ${x.lot.lot_no}` : ""}
                        {x.description ? `. ${x.description}` : ""}
                      </p>
                    </div>
                    <span className="font-display tabular whitespace-nowrap text-lg font-semibold">{formatMoney(Number(x.amount))}</span>
                    <ConfirmRemove action={voidExpense.bind(null, x.id)} question={`Remove ${formatMoney(Number(x.amount))}?`} />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {removed.length > 0 && (
            <details className="glass mt-5 rounded-2xl">
              <summary className="flex cursor-pointer items-center justify-between gap-3 px-5 py-3.5 text-sm font-semibold">
                <span className="flex items-center gap-2">
                  <RotateCcw className="size-4 text-muted" aria-hidden="true" /> Removed expenses ({removed.length})
                </span>
                <span className="text-xs font-normal text-muted">Tap to see and restore</span>
              </summary>
              <ul className="divide-y divide-line border-t border-line">
                {removed.map((x) => (
                  <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 opacity-80">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold line-through decoration-muted/60">{x.category}</p>
                      <p className="truncate text-xs text-muted">
                        {formatDate(x.expense_date)}
                        {x.lot ? `, for ${x.lot.lot_no}` : ""}
                        {x.description ? `. ${x.description}` : ""}
                        {x.voided_at ? ` · removed ${formatDate(x.voided_at.slice(0, 10))}` : ""}
                        {x.void_reason && x.void_reason !== "Entered in error" ? ` (${x.void_reason})` : ""}
                      </p>
                    </div>
                    <span className="font-display tabular whitespace-nowrap font-semibold">{formatMoney(Number(x.amount))}</span>
                    <form action={restoreExpense.bind(null, x.id)}>
                      <Button type="submit" variant="secondary" small>
                        <RotateCcw className="size-3.5" aria-hidden="true" /> Restore
                      </Button>
                    </form>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </div>
    </>
  );
}
