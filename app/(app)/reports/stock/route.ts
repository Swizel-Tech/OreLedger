import { canUse, getAccess } from "@/lib/access";
import { loadReport, resolvePeriod } from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";
import { movementLabels } from "@/lib/types";

/** Every movement of Wendish stock in the chosen dates as a CSV file that opens in Excel. */
export async function GET(request: Request) {
  const access = await getAccess();
  if (!access) return new Response("Sign in first.", { status: 401 });
  if (!canUse(access, "reports") && !canUse(access, "stock")) return new Response("You do not have access to this report.", { status: 403 });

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
    ["Date", "Mineral", "What happened", "Reference", "Name", "Note", "Into stock (kg)", "Out of stock (kg)"],
    ...report.stockMoves.map((m) => [
      m.moved_on,
      m.mineral_name,
      movementLabels[m.kind],
      m.lot_no ?? m.sale_no ?? "",
      m.party_name ?? "",
      m.note ?? "",
      Number(m.kg) > 0 ? Number(m.kg) : "",
      Number(m.kg) < 0 ? -Number(m.kg) : "",
    ]),
  ];
  const csv = "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n");

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="wendish-stock-history-${period.from}-to-${period.to}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
