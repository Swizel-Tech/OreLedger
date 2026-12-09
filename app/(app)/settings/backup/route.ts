import { getAccess } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import { todayISO } from "@/lib/utils";

// Every table that holds business records, in an order that can be loaded back in.
const tables = [
  "settings",
  "minerals",
  "parties",
  "staff",
  "ore_purchases",
  "lots",
  "lot_outputs",
  "stock_adjustments",
  "sales",
  "sale_items",
  "investments",
  "investment_lots",
  "dividends",
  "invoices",
  "invoice_items",
  "payments",
  "expenses",
  "salary_payments",
  "labour_entries",
  "app_users",
  "doc_counters",
];

/**
 * One file with every business record, for safekeeping. Owner and admins only.
 * It does not hold passwords: sign-ins live in Supabase's own login system.
 */
export async function GET() {
  const access = await getAccess();
  if (!access) return new Response("Sign in first.", { status: 401 });
  if (!access.isManager) return new Response("Only the owner or an admin can download a backup.", { status: 403 });

  const supabase = await createClient();
  const data: Record<string, unknown[]> = {};
  const problems: Record<string, string> = {};

  for (const table of tables) {
    const rows: unknown[] = [];
    // The database hands back at most 1,000 rows at a time, so read in pages.
    for (let from = 0; from < 200_000; from += 1000) {
      const page = await supabase.from(table).select("*").range(from, from + 999);
      if (page.error) {
        problems[table] = page.error.message;
        break;
      }
      rows.push(...(page.data ?? []));
      if ((page.data ?? []).length < 1000) break;
    }
    data[table] = rows;
  }

  const body = JSON.stringify(
    {
      app: "Wendish Global Limited (OreLedger)",
      made_at: new Date().toISOString(),
      made_by: access.email,
      counts: Object.fromEntries(Object.entries(data).map(([table, rows]) => [table, rows.length])),
      problems,
      data,
    },
    null,
    1,
  );

  return new Response(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="wendish-backup-${todayISO()}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
