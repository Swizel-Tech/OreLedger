import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AlertTriangle, CheckCircle2, Pencil } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button, Card, EmptyState, Journey, LinkButton, Ring, inputClass, td, th } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import {
  destinationLabels,
  settlementLabels,
  statusLabels,
  type Lot,
  type LotOutput,
  type SettlementSummary,
  type WeightCheck,
} from "@/lib/types";
import { cn, formatDate, formatDateTime, formatKg, formatMoney, formatPct, formatTime, tonnesNumber } from "@/lib/utils";
import { setOutputPrice, voidOutput } from "../actions";
import { OutputForm, StatusActions, VoidLot } from "../lot-controls";

export const metadata: Metadata = { title: "Lot" };

type LotRow = Lot & { customer: { id: string; name: string } | null; mineral: { name: string } | null };
type OutputRow = LotOutput & { mineral: { name: string; is_waste: boolean } | null };

type AuditRow = { at: string; action: string; old_data: Record<string, unknown> | null; new_data: Record<string, unknown> | null };

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-[15px] font-medium">{children}</dd>
    </div>
  );
}

/** Turns the audit trail for this lot into a readable list of what happened and when. */
function timeline(rows: AuditRow[]) {
  const events: { at: string; text: string }[] = [];
  for (const r of rows) {
    if (r.action === "insert") {
      events.push({ at: r.at, text: "Lot recorded at weigh-in" });
      continue;
    }
    const before = r.old_data ?? {};
    const after = r.new_data ?? {};
    if (before.status !== after.status && typeof after.status === "string" && after.status in statusLabels) {
      events.push({ at: r.at, text: after.status === "void" ? "Lot voided" : `Moved to “${statusLabels[after.status as keyof typeof statusLabels]}”` });
    }
    if (before.settlement !== after.settlement && typeof after.settlement === "string" && after.settlement in settlementLabels) {
      events.push({ at: r.at, text: `Settlement set: ${settlementLabels[after.settlement as keyof typeof settlementLabels]}` });
    }
    if (before.gross_kg !== after.gross_kg || before.tare_kg !== after.tare_kg) {
      events.push({ at: r.at, text: "Weights corrected" });
    }
    if (before.separation_rate_per_tonne !== after.separation_rate_per_tonne || before.separation_fee_waived !== after.separation_fee_waived) {
      events.push({ at: r.at, text: after.separation_fee_waived ? "Separation fee waived" : "Separation rate changed" });
    }
  }
  return events;
}

const journeySteps = ["Received", "In separation", "Separated", "Settled", "Closed"];
const journeyIndex = { received: 0, processing: 1, separated: 2, settled: 3, closed: 4, void: 0 } as const;

export default async function LotPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  const [lotRes, outputsRes, checkRes, summaryRes, mineralsRes, settingsRes, auditRes] = await Promise.all([
    supabase.from("lots").select("*, customer:parties(id, name), mineral:minerals(name)").eq("id", id).maybeSingle(),
    supabase
      .from("lot_outputs")
      .select("*, mineral:minerals(name, is_waste)")
      .eq("lot_id", id)
      .is("voided_at", null)
      .order("created_at"),
    supabase.from("lot_weight_check").select("*").eq("lot_id", id).maybeSingle(),
    supabase.from("lot_settlement_summary").select("*").eq("lot_id", id).maybeSingle(),
    supabase.from("minerals").select("id, name, is_waste").eq("can_be_output", true).eq("is_active", true).order("is_waste").order("name"),
    supabase.from("settings").select("weight_tolerance_pct").maybeSingle(),
    supabase
      .from("audit_log")
      .select("at, action, old_data, new_data")
      .eq("table_name", "lots")
      .eq("row_id", id)
      .order("at"),
  ]);

  if (!lotRes.data) notFound();
  const lot = lotRes.data as unknown as LotRow;
  const outputs = (outputsRes.data ?? []) as unknown as OutputRow[];
  const check = checkRes.data as WeightCheck | null;
  const summary = summaryRes.data as SettlementSummary | null;
  const tolerance = Number(settingsRes.data?.weight_tolerance_pct ?? 5);

  const isVoid = Boolean(lot.voided_at);
  const raw = lot.settlement === "raw_buyout";
  const buyout = lot.settlement === "company_buyout";
  const locked = isVoid || lot.status === "closed";
  const events = timeline((auditRes.data ?? []) as AuditRow[]);
  const arrivalTime = formatTime(lot.arrival_time);
  const closedAt = isVoid ? 4 : lot.status === "closed" ? 5 : journeyIndex[lot.status];
  const unpriced = buyout && outputs.some((o) => !o.mineral?.is_waste && o.buy_price_per_kg == null);

  return (
    <>
      <PageHeader
        back={{ href: "/lots", label: "Lots" }}
        title={lot.lot_no}
        description={`${lot.mineral?.name ?? "Ore"} ${
          lot.source === "own_purchase" ? "for Wendish stock" : `from ${lot.customer?.name ?? "customer"}`
        }, arrived ${formatDate(lot.arrival_date)}${arrivalTime ? ` at ${arrivalTime}` : ""}`}
        actions={
          !isVoid && (
            <>
              {lot.status !== "closed" && (
                <LinkButton href={`/lots/${lot.id}/edit`} variant="secondary">
                  <Pencil className="size-4" aria-hidden="true" /> Edit lot
                </LinkButton>
              )}
              <StatusActions lotId={lot.id} status={lot.status} settlement={lot.settlement} />
            </>
          )
        }
      />

      {isVoid && (
        <p role="alert" className="mb-6 rounded-lg border border-danger/40 bg-danger/10 p-4 text-sm text-danger">
          This lot was voided on {formatDate(lot.voided_at)}. Reason: {lot.void_reason}
        </p>
      )}

      {!isVoid && !raw && (
        <div className="mb-6 rounded-2xl border border-line bg-surface px-3 py-5 shadow-card sm:px-6">
          <Journey steps={journeySteps} current={closedAt} />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="self-start overflow-hidden rounded-2xl bg-side text-side-ink shadow-card">
          <div className="px-5 pb-5 pt-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-side-muted">Net weight</p>
              <span className="rounded-full bg-white/12 px-2.5 py-0.5 text-xs font-semibold text-white">{statusLabels[lot.status]}</span>
            </div>
            <p className="mt-2 flex items-baseline gap-2">
              <span className="font-display tabular text-6xl font-semibold leading-none text-white">{tonnesNumber(lot.net_kg)}</span>
              <span className="text-lg font-medium text-highlight">tonnes</span>
            </p>
            <p className="tabular mt-2 text-sm text-side-muted">{formatKg(lot.net_kg)}</p>
          </div>
          <dl className="grid grid-cols-2 divide-x divide-white/10 border-t border-white/10 text-sm">
            <div className="px-5 py-3">
              <dt className="text-side-muted">Gross</dt>
              <dd className="tabular font-medium text-white">{formatKg(lot.gross_kg)}</dd>
            </div>
            <div className="px-5 py-3">
              <dt className="text-side-muted">Tare</dt>
              <dd className="tabular font-medium text-white">{formatKg(lot.tare_kg)}</dd>
            </div>
          </dl>
        </div>

        <Card title="Truck and timing">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 p-5">
            <Fact label="Arrived">
              {formatDate(lot.arrival_date)}
              <span className="block text-xs font-normal text-muted">{arrivalTime ?? "Time not recorded"}</span>
            </Fact>
            <Fact label="Separated">
              {lot.separated_on ? (
                lot.separated_at ? formatDateTime(lot.separated_at) : formatDate(lot.separated_on)
              ) : raw ? (
                <span className="font-normal text-muted">Not separated (sold raw)</span>
              ) : (
                <span className="text-sm font-normal text-muted">Not yet. It fills in when you mark the lot separated.</span>
              )}
            </Fact>
            <Fact label="Truck plate">{lot.truck_plate ?? "—"}</Fact>
            <Fact label="Driver">
              {lot.driver_name ?? "—"}
              {lot.driver_phone && <span className="block text-xs font-normal text-muted">{lot.driver_phone}</span>}
            </Fact>
            <Fact label="Grade at intake">
              {lot.input_grade_pct != null ? formatPct(lot.input_grade_pct) : "—"}
              {lot.input_grade_note && <span className="block text-xs font-normal text-muted">{lot.input_grade_note}</span>}
            </Fact>
            <Fact label="Recorded">{formatDateTime(lot.created_at)}</Fact>
            {lot.notes && (
              <div className="col-span-2">
                <Fact label="Notes">{lot.notes}</Fact>
              </div>
            )}
          </dl>
        </Card>

        <Card title="Settlement">
          <dl className="flex flex-col gap-3 p-5">
            <Fact label="How it settles">
              {lot.settlement ? settlementLabels[lot.settlement] : <span className="text-warn">Not decided yet (use Edit lot)</span>}
            </Fact>
            {raw ? (
              <>
                <Fact label="Raw ore price">{formatMoney(lot.raw_price_per_kg)} per kg</Fact>
                <Fact label="Wendish pays the customer">
                  <span className="font-display tabular text-2xl">{formatMoney(summary?.company_owes ?? lot.raw_buy_amount)}</span>
                </Fact>
              </>
            ) : lot.settlement === "company_own" ? (
              <p className="text-sm text-muted">No separation fee. Outputs go to Wendish stock.</p>
            ) : (
              <>
                <Fact label="Separation fee">
                  <span className="tabular">{formatMoney(lot.separation_fee)}</span>
                  <span className="block text-xs font-normal text-muted">
                    {lot.separation_fee_waived
                      ? "Waived on this lot"
                      : `${formatMoney(lot.separation_rate_per_tonne)} per tonne × ${tonnesNumber(lot.net_kg)} tonnes`}
                  </span>
                </Fact>
                {buyout && (
                  <>
                    <Fact label="Value of minerals bought">
                      <span className="tabular">{formatMoney(summary?.purchase_value ?? 0)}</span>
                    </Fact>
                    <Fact label="Wendish pays the customer (after fee)">
                      <span className={cn("font-display tabular text-2xl", (summary?.company_owes ?? 0) < 0 && "text-danger")}>
                        {formatMoney(summary?.company_owes ?? 0)}
                      </span>
                    </Fact>
                    {unpriced && <p className="text-xs text-warn">Some outputs have no buy price yet, so this total is incomplete.</p>}
                  </>
                )}
                {lot.settlement === "separation_fee" && (
                  <Fact label="Customer pays">
                    <span className="font-display tabular text-2xl">{formatMoney(summary?.customer_owes ?? lot.separation_fee)}</span>
                  </Fact>
                )}
              </>
            )}
          </dl>
        </Card>
      </div>

      {raw ? (
        <p className="mt-6 rounded-xl border border-dashed border-line bg-surface p-5 text-sm text-muted">
          Raw buy-out: this ore is not separated. {tonnesNumber(lot.net_kg)} tonnes ({formatKg(lot.net_kg)}) of {lot.mineral?.name ?? "ore"} went into Wendish stock.
        </p>
      ) : (
        <>
          <Card title="What came out of separation" className="mt-6">
            {outputs.length === 0 ? (
              <EmptyState title="Nothing recorded yet">Add each mineral and the tailings as they are weighed.</EmptyState>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="border-b border-line">
                    <tr>
                      <th className={th}>Mineral</th>
                      <th className={cn(th, "text-right")}>Weight</th>
                      <th className={th}>Goes to</th>
                      <th className={cn(th, "hidden md:table-cell")}>Weighed at</th>
                      {buyout && <th className={th}>Buy price (₦/kg)</th>}
                      {buyout && <th className={cn(th, "text-right")}>Value</th>}
                      {!locked && <th className={th}></th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {outputs.map((o) => (
                      <tr key={o.id}>
                        <td className={td}>
                          {o.mineral?.name ?? "—"}
                          {o.notes && <span className="block text-xs text-muted">{o.notes}</span>}
                          <span className="block text-xs text-muted md:hidden">{formatDateTime(o.created_at)}</span>
                        </td>
                        <td className={cn(td, "tabular whitespace-nowrap text-right")}>{formatKg(o.weight_kg)}</td>
                        <td className={td}>{destinationLabels[o.destination]}</td>
                        <td className={cn(td, "hidden whitespace-nowrap text-muted md:table-cell")}>{formatDateTime(o.created_at)}</td>
                        {buyout && (
                          <td className={td}>
                            {o.mineral?.is_waste ? (
                              "—"
                            ) : locked ? (
                              formatMoney(o.buy_price_per_kg)
                            ) : (
                              <form action={setOutputPrice.bind(null, o.id, lot.id)} className="flex items-center gap-2">
                                <input
                                  name="buy_price_per_kg"
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  defaultValue={o.buy_price_per_kg ?? ""}
                                  aria-label={`Buy price per kg for ${o.mineral?.name ?? "output"}`}
                                  className={cn(inputClass, "mt-0 w-32")}
                                />
                                <Button type="submit" variant="secondary" small>
                                  Save
                                </Button>
                              </form>
                            )}
                          </td>
                        )}
                        {buyout && (
                          <td className={cn(td, "tabular whitespace-nowrap text-right")}>
                            {o.mineral?.is_waste || o.buy_price_per_kg == null ? "—" : formatMoney(o.buy_amount)}
                          </td>
                        )}
                        {!locked && (
                          <td className={cn(td, "text-right")}>
                            <form action={voidOutput.bind(null, o.id, lot.id)}>
                              <Button type="submit" variant="danger" small title="Remove this line (kept in the audit log)">
                                Remove
                              </Button>
                            </form>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {!locked && (
              <OutputForm
                lotId={lot.id}
                settlement={lot.settlement}
                minerals={(mineralsRes.data ?? []) as { id: string; name: string; is_waste: boolean }[]}
              />
            )}
          </Card>

          {check && outputs.length > 0 && (
            <Card title="Weight check" className="mt-6">
              <div className="flex flex-wrap items-center gap-6 p-5">
                <Ring pct={check.recovery_pct} size={112} tone="brass" label={`Recovery ${formatPct(check.recovery_pct)}`}>
                  <div>
                    <p className="font-display tabular text-2xl font-semibold leading-none">{formatPct(check.recovery_pct)}</p>
                    <p className="mt-1 text-[11px] text-muted">recovered</p>
                  </div>
                </Ring>
                <dl className="grid flex-1 grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
                  <Fact label="Went in">{formatKg(check.net_kg)}</Fact>
                  <Fact label="Minerals out">{formatKg(check.minerals_kg)}</Fact>
                  <Fact label="Tailings">{formatKg(check.waste_kg)}</Fact>
                  <Fact label="Unaccounted">
                    {formatKg(check.variance_kg)} <span className="font-normal text-muted">({formatPct(check.variance_pct)})</span>
                  </Fact>
                </dl>
              </div>
              {Math.abs(check.variance_pct) > tolerance ? (
                <p className="flex items-start gap-2 border-t border-line px-5 py-3 text-sm text-danger">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {check.variance_kg > 0
                    ? `${formatKg(check.variance_kg)} is not accounted for. That is beyond the ${formatPct(tolerance)} tolerance. If separation is still going on, keep adding outputs; otherwise check the weights and the tailings.`
                    : `More came out than went in by ${formatKg(Math.abs(check.variance_kg))}. Check the weights entered.`}
                </p>
              ) : (
                <p className="flex items-center gap-2 border-t border-line px-5 py-3 text-sm text-ok">
                  <CheckCircle2 className="size-4" aria-hidden="true" />
                  Within the {formatPct(tolerance)} tolerance.
                </p>
              )}
            </Card>
          )}
        </>
      )}

      {events.length > 0 && (
        <Card title="Activity" description="Every step, with the time it happened." className="mt-6">
          <ol className="p-5">
            {events.map((ev, i) => (
              <li key={i} className="relative flex gap-4 pb-5 last:pb-0">
                {i < events.length - 1 && <span aria-hidden="true" className="absolute left-[5px] top-4 h-full w-px bg-line" />}
                <span aria-hidden="true" className="relative mt-1.5 size-[11px] shrink-0 rounded-full border-2 border-brand bg-surface" />
                <div>
                  <p className="text-sm font-medium">{ev.text}</p>
                  <p className="text-xs text-muted">{formatDateTime(ev.at)}</p>
                </div>
              </li>
            ))}
          </ol>
        </Card>
      )}

      {!isVoid && lot.status !== "closed" && (
        <div className="mt-8 border-t border-line pt-5">
          <VoidLot lotId={lot.id} />
        </div>
      )}
    </>
  );
}
