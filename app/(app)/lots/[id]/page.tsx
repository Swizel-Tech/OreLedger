import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AlertTriangle, CheckCircle2, Pencil } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Badge, Button, Card, EmptyState, LinkButton, inputClass, td, th } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import {
  destinationLabels,
  settlementLabels,
  statusLabels,
  statusTone,
  type Lot,
  type LotOutput,
  type SettlementSummary,
  type WeightCheck,
} from "@/lib/types";
import { cn, formatDate, formatKg, formatMoney, formatPct } from "@/lib/utils";
import { setOutputPrice, voidOutput } from "../actions";
import { OutputForm, StatusActions, VoidLot } from "../lot-controls";

export const metadata: Metadata = { title: "Lot" };

type LotRow = Lot & { customer: { id: string; name: string } | null; mineral: { name: string } | null };
type OutputRow = LotOutput & { mineral: { name: string; is_waste: boolean } | null };

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium">{children}</dd>
    </div>
  );
}

export default async function LotPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  const [lotRes, outputsRes, checkRes, summaryRes, mineralsRes, settingsRes] = await Promise.all([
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
  const unpriced = buyout && outputs.some((o) => !o.mineral?.is_waste && o.buy_price_per_kg == null);

  return (
    <>
      <PageHeader
        title={lot.lot_no}
        description={`${lot.mineral?.name ?? "Ore"} from ${
          lot.source === "own_purchase" ? "the ED (own ore)" : (lot.customer?.name ?? "customer")
        }, arrived ${formatDate(lot.arrival_date)}`}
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

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Weigh-in" className="lg:col-span-2">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 p-5 sm:grid-cols-3">
            <Fact label="Status">
              <Badge tone={statusTone[lot.status]}>{statusLabels[lot.status]}</Badge>
            </Fact>
            <Fact label="Gross">{formatKg(lot.gross_kg)}</Fact>
            <Fact label="Tare">{formatKg(lot.tare_kg)}</Fact>
            <Fact label="Net weight">
              <span className="tabular">{formatKg(lot.net_kg)}</span>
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
            <Fact label="Separated on">{formatDate(lot.separated_on)}</Fact>
            {lot.notes && (
              <div className="col-span-2 sm:col-span-3">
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
                <Fact label="Company pays the customer">
                  <span className="tabular text-lg">{formatMoney(summary?.company_owes ?? lot.raw_buy_amount)}</span>
                </Fact>
              </>
            ) : lot.settlement === "company_own" ? (
              <p className="text-sm text-muted">No separation fee. Outputs go to company stock.</p>
            ) : (
              <>
                <Fact label="Separation fee">
                  <span className="tabular">{formatMoney(lot.separation_fee)}</span>
                  <span className="block text-xs font-normal text-muted">
                    {lot.separation_fee_waived
                      ? "Waived on this lot"
                      : `${formatMoney(lot.separation_rate_per_tonne)} × ${(lot.net_kg / 1000).toLocaleString("en-NG", { maximumFractionDigits: 3 })} tonnes`}
                  </span>
                </Fact>
                {buyout && (
                  <>
                    <Fact label="Value of minerals bought">
                      <span className="tabular">{formatMoney(summary?.purchase_value ?? 0)}</span>
                    </Fact>
                    <Fact label="Company pays the customer (after fee)">
                      <span className={cn("tabular text-lg", (summary?.company_owes ?? 0) < 0 && "text-danger")}>
                        {formatMoney(summary?.company_owes ?? 0)}
                      </span>
                    </Fact>
                    {unpriced && <p className="text-xs text-warn">Some outputs have no buy price yet, so this total is incomplete.</p>}
                  </>
                )}
                {lot.settlement === "separation_fee" && (
                  <Fact label="Customer pays">
                    <span className="tabular text-lg">{formatMoney(summary?.customer_owes ?? lot.separation_fee)}</span>
                  </Fact>
                )}
              </>
            )}
          </dl>
        </Card>
      </div>

      {raw ? (
        <p className="mt-6 rounded-xl border border-dashed border-line bg-surface p-5 text-sm text-muted">
          Raw buy-out: this ore is not separated. {formatKg(lot.net_kg)} of {lot.mineral?.name ?? "ore"} is in company stock.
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
                        </td>
                        <td className={cn(td, "tabular whitespace-nowrap text-right")}>{formatKg(o.weight_kg)}</td>
                        <td className={td}>{destinationLabels[o.destination]}</td>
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
              <div className="grid gap-x-6 gap-y-4 p-5 sm:grid-cols-5">
                <Fact label="Went in">{formatKg(check.net_kg)}</Fact>
                <Fact label="Minerals out">{formatKg(check.minerals_kg)}</Fact>
                <Fact label="Tailings">{formatKg(check.waste_kg)}</Fact>
                <Fact label="Unaccounted">
                  {formatKg(check.variance_kg)} <span className="font-normal text-muted">({formatPct(check.variance_pct)})</span>
                </Fact>
                <Fact label="Recovery">{formatPct(check.recovery_pct)}</Fact>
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

      {!isVoid && lot.status !== "closed" && (
        <div className="mt-8 border-t border-line pt-5">
          <VoidLot lotId={lot.id} />
        </div>
      )}
    </>
  );
}
