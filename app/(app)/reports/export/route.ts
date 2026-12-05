import { canUse, getAccess } from "@/lib/access";
import { loadReport, resolvePeriod } from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";

/** The money ledger for the chosen dates as a CSV file that opens in Excel. */
export async function GET(request: Request) {
  const access = await getAccess();
  if (!access) return new Response("Sign in first.", { status: 401 });
  if (!canUse(access, "reports")) return new Response("You do not have access to reports.", { status: 403 });

  const url = new URL(request.url);
  const period = resolvePeriod(Object.fromEntries(url.searchParams));
  const report = await loadReport(await createClient(), period);

  // A cell starting with = + - or @ would run as a formula in Excel, so it is made plain text.
  const cell = (value: string | number) => {
    let text = String(value ?? "");
    if (/^[=+\-@]/.test(text) && typeof value !== "number") text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };
  const rows = [
    ["Date", "Type", "Receipt / document", "Name", "Details", "Money in (NGN)", "Money out (NGN)"],
    ...report.ledger.map((l) => [l.date, l.type, l.document, l.name, l.detail, l.direction === "in" ? l.amount.toFixed(2) : "", l.direction === "out" ? l.amount.toFixed(2) : ""]),
  ];
  const csv = "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n");

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="wendish-ledger-${period.from}-to-${period.to}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
