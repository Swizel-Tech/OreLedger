import { notFound, redirect } from "next/navigation";
import { AlertTriangle, CheckCircle2, Pencil } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Badge, Button, Card, EmptyState, Journey, LinkButton, Ring, buttonClass, inputClass, td, th } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import {
  destinationLabels,
  settlementLabels,
  statusLabels,
  invoiceStatusLabels,
  invoiceStatusTone,
  invoiceTitles,
  type InvoiceSummary,
  type Lot,
  type LotOutput,
  type SettlementSummary,
  type WeightCheck,
  type CustomerStock,
  goodsHref,
} from "@/lib/types";
import { cn, formatDate, formatDateTime, formatKg, formatMoney, formatPct, formatTime, tonnesNumber } from "@/lib/utils";
import { removeLotCost, setOutputBuy, voidOutput } from "./actions";
import { ActionButton } from "@/components/money-forms";
import { createLotInvoice } from "../invoices/actions";
import { CollectedControl, CostsForm, OutputForm, SettlementChooser, StatusActions, VoidLot } from "./lot-controls";
import { DownloadButton } from "@/components/download-button";
import { MoneyInput } from "@/components/money-input";
import Link from "next/link";
import { FileText } from "lucide-react";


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
      events.push({ at: r.at, text: "Recorded at weigh-in" });
      continue;
    }
    const before = r.old_data ?? {};
    const after = r.new_data ?? {};
    if (before.status !== after.status && typeof after.status === "string" && after.status in statusLabels) {
      events.push({ at: r.at, text: after.status === "void" ? "Voided" : `Moved to “${statusLabels[after.status as keyof typeof statusLabels]}”` });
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

/**
 * One delivery, from weigh-in to settlement. Customers' goods are shown under Goods in,
 * goods Wendish bought under Purchases; opening one in the wrong section moves you across.
 */
export async function LotDetail({ id, section }: { id: string; section: "lots" | "purchases" }) {
  const supabase = await createClient();

  const [lotRes, outputsRes, checkRes, summaryRes, mineralsRes, settingsRes, auditRes, invoiceRes, purchaseRes, costsRes] = await Promise.all([
    supabase.from("lots").select("*, customer:parties!lots_customer_id_fkey(id, name), mineral:minerals(name)").eq("id", id).maybeSingle(),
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
    supabase.from("invoice_summary").select("id, invoice_no, kind, status, balance, total").eq("lot_id", id).is("voided_at", null).limit(1),
    supabase.from("purchase_summary").select("id, purchase_no, total_cost").eq("lot_id", id).limit(1),
    supabase.from("expenses").select("id, category, amount, paid_to, created_at").eq("lot_id", id).is("voided_at", null).order("created_at"),
  ]);
  const invoice = (invoiceRes.data?.[0] ?? null) as Pick<InvoiceSummary, "id" | "invoice_no" | "kind" | "status" | "balance" | "total"> | null;
  const purchase = (purchaseRes.data?.[0] ?? null) as { id: string; purchase_no: string; total_cost: number } | null;

  if (!lotRes.data) notFound();
  const lot = lotRes.data as unknown as LotRow;
  const ownGoods = lot.source === "own_purchase";
  if (ownGoods !== (section === "purchases")) redirect(goodsHref(lot));
  const home = ownGoods ? { href: "/purchases", label: "Purchases" } : { href: "/lots", label: "Goods in" };
  // What this customer still has in the shed from this delivery (empty before the latest database update).
  const held = ownGoods ? [] : ((await supabase.from("customer_stock").select("*").eq("lot_id", id)).data ?? []) as CustomerStock[];
  const supplier = lot.supplier_id ? ((await supabase.from("parties").select("id, name").eq("id", lot.supplier_id).maybeSingle()).data as { id: string; name: string } | null) : null;
  const outputs = (outputsRes.data ?? []) as unknown as OutputRow[];
  const check = checkRes.data as WeightCheck | null;
  const summary = summaryRes.data as SettlementSummary | null;
  const tolerance = Number(settingsRes.data?.weight_tolerance_pct ?? 5);

  // Wendish goods: suggest separating what is still on hand, in case some was sold raw.
  let separationInput: { netKg: number; suggestedKg: number } | undefined;
  if (lot.settlement === "company_own" && lot.status === "received") {
    const { data: held } = await supabase.from("stock_on_hand").select("on_hand_kg").eq("mineral_id", lot.input_mineral_id).maybeSingle();
    const net = Number(lot.net_kg);
    const onHand = held ? Number(held.on_hand_kg) : net;
    separationInput = { netKg: net, suggestedKg: onHand > 0 && onHand < net ? onHand : net };
  }
  const separatedKg = lot.separation_input_kg != null ? Number(lot.separation_input_kg) : null;

  const isVoid = Boolean(lot.voided_at);
  const raw = lot.settlement === "raw_buyout";
  const buyout = lot.settlement === "company_buyout";
  const locked = isVoid || lot.status === "closed";
  const events = timeline((auditRes.data ?? []) as AuditRow[]);
  const arrivalTime = formatTime(lot.arrival_time);
  const closedAt = isVoid ? 4 : lot.status === "closed" ? 5 : journeyIndex[lot.status];
  const unpriced = buyout && outputs.some((o) => o.destination === "company_stock" && !o.mineral?.is_waste && o.buy_price_per_kg == null);
  const notStarted = lot.status === "received";

  // What the goods cost to get here: the goods themselves plus every cost on the delivery.
  const costs = (costsRes.data ?? []) as { id: string; category: string; amount: number; paid_to: string | null; created_at: string }[];
  const costsTotal = costs.reduce((sum, c) => sum + Number(c.amount), 0);
  const tonnes = Number(lot.net_kg) / 1000;
  const goodsValue = lot.goods_price_per_tonne != null ? Math.round(tonnes * Number(lot.goods_price_per_tonne) * 100) / 100 : purchase ? Number(purchase.total_cost) : 0;
  const landed = goodsValue + costsTotal;

  return (
    <>
      <PageHeader
        back={home}
        title={lot.lot_no}
        description={`${lot.mineral?.name ?? "Ore"} ${
          ownGoods ? `bought ${supplier ? `from ${supplier.name} ` : ""}for Wendish stock` : `from ${lot.customer?.name ?? "customer"}`
        }, arrived ${formatDate(lot.arrival_date)}${arrivalTime ? ` at ${arrivalTime}` : ""}`}
        actions={
          !isVoid && (
            <>
              {lot.status !== "closed" && (
                <LinkButton href={goodsHref(lot, "/edit")} variant="secondary">
                  <Pencil className="size-4" aria-hidden="true" /> Edit
                </LinkButton>
              )}
              {!raw && outputs.length > 0 && (
                <DownloadButton href={`/lots/export?lot=${lot.id}`} filename={`Separation-${lot.lot_no}.csv`} mime="text/csv" className={buttonClass("secondary")}>
                  Separation record
                </DownloadButton>
              )}
              {/* "Start separation" sits in the separation card below, so it is not shown twice. */}
              {(raw || lot.status !== "received") && <StatusActions lotId={lot.id} status={lot.status} settlement={lot.settlement} />}
            </>
          )
        }
      />

      {isVoid && (
        <p role="alert" className="mb-6 rounded-lg border border-danger/40 bg-danger/10 p-4 text-sm text-danger">
          This delivery was voided on {formatDate(lot.voided_at)}. Reason: {lot.void_reason}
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
            {separatedKg != null && (
              <p className="tabular mt-1 text-sm text-side-muted">
                {formatKg(separatedKg)} went into separation. {formatKg(Number(lot.net_kg) - separatedKg)} sold or kept raw.
              </p>
            )}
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
                <span className="text-sm font-normal text-muted">Not yet. It fills in when you mark it separated.</span>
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
              {lot.settlement ? settlementLabels[lot.settlement] : isVoid ? "Not decided" : <SettlementChooser lotId={lot.id} />}
            </Fact>
            {raw ? (
              <>
                <Fact label="Raw ore price">{formatMoney(lot.raw_price_per_kg)} per kg</Fact>
                <Fact label="Wendish pays the customer">
                  <span className="font-display tabular text-2xl">{formatMoney(summary?.company_owes ?? lot.raw_buy_amount)}</span>
                </Fact>
              </>
            ) : lot.settlement === "company_own" ? (
              <>
                <p className="text-sm text-muted">No separation fee. Everything that comes out goes into Wendish stock.</p>
                {lot.goods_price_per_tonne != null && (
                  <Fact label="Goods cost">
                    <span className="font-display tabular text-2xl">{formatMoney(goodsValue)}</span>
                    <span className="block text-xs font-normal text-muted">
                      {formatMoney(lot.goods_price_per_tonne)} per tonne × {tonnesNumber(lot.net_kg)} tonnes
                    </span>
                  </Fact>
                )}
              </>
            ) : (
              <>
                <Fact label="Separation fee">
                  <span className="tabular">{formatMoney(lot.separation_fee)}</span>
                  <span className="block text-xs font-normal text-muted">
                    {lot.separation_fee_waived
                      ? "Waived on this delivery"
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
          <div className="border-t border-line p-5">
            {lot.settlement === "company_own" ? (
              purchase ? (
                <p className="text-sm">
                  Supplier account{" "}
                  <Link href={`/purchases/order/${purchase.id}`} className="font-medium text-brand hover:underline">
                    {purchase.purchase_no}
                  </Link>{" "}
                  for {formatMoney(Number(purchase.total_cost))}.
                </p>
              ) : (
                <p className="text-sm text-muted">In Wendish stock from the day it arrived.</p>
              )
            ) : invoice ? (
              <Link href={`/invoices/${invoice.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-3 transition hover:border-brand/50">
                <span className="flex min-w-0 items-center gap-2.5">
                  <FileText className="size-5 shrink-0 text-brand" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{invoice.invoice_no}</span>
                    <span className="block text-xs text-muted">
                      {invoiceTitles[invoice.kind]}.{" "}
                      {Number(invoice.balance) > 0.004 ? `${formatMoney(Number(invoice.balance))} outstanding` : "Paid in full"}
                    </span>
                  </span>
                </span>
                <Badge tone={invoiceStatusTone[invoice.status]}>{invoiceStatusLabels[invoice.status]}</Badge>
              </Link>
            ) : isVoid || !lot.settlement ? (
              <p className="text-sm text-muted">{isVoid ? "No invoice." : "Choose how it settles to create its invoice."}</p>
            ) : (
              <div className="flex flex-col items-start gap-2">
                <ActionButton
                  action={createLotInvoice.bind(null, lot.id)}
                  label={lot.settlement === "separation_fee" ? "Create invoice" : "Create settlement statement"}
                  pendingLabel="Creating…"
                />
                <p className="text-xs text-muted">
                  {lot.settlement === "separation_fee"
                    ? "Bills the customer for the separation fee."
                    : lot.settlement === "company_buyout"
                      ? "Lists the minerals Wendish is buying, less the separation fee. Each one bought needs a price first."
                      : "States what Wendish pays for the raw ore."}
                </p>
              </div>
            )}
          </div>
        </Card>
      </div>

      {raw ? (
        <p className="mt-6 rounded-xl border border-dashed border-line bg-surface p-5 text-sm text-muted">
          Raw buy-out: this ore is not separated. {tonnesNumber(lot.net_kg)} tonnes ({formatKg(lot.net_kg)}) of {lot.mineral?.name ?? "ore"} went into Wendish stock.
        </p>
      ) : (
        <>
          <Card
            title="What came out of separation"
            description={buyout ? "Mark each mineral as bought by Wendish (it enters stock) or handed back to the customer." : undefined}
            className="mt-6"
          >
            {notStarted && !isVoid ? (
              <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
                <p className="font-display text-xl font-semibold">Separation has not started</p>
                <p className="max-w-md text-sm text-muted">
                  {ownGoods
                    ? "These goods are already in Wendish stock and can be sold as they are. Start separation only if they need separating; you will then enter each mineral that comes out."
                    : "Start separation first. You will then be asked to enter each mineral that comes out, and the tailings, as they are weighed."}
                </p>
                <StatusActions lotId={lot.id} status={lot.status} settlement={lot.settlement} input={separationInput} />
              </div>
            ) : outputs.length === 0 ? (
              <EmptyState title={lot.status === "processing" ? "Separation is under way" : "Nothing recorded yet"}>
                Enter each mineral and the tailings below as they are weighed. When everything is in, tap Mark separated at the top.
              </EmptyState>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="border-b border-line">
                    <tr>
                      <th className={th}>Mineral</th>
                      <th className={cn(th, "text-right")}>Weight</th>
                      <th className={th}>Goes to</th>
                      <th className={cn(th, "hidden md:table-cell")}>Weighed at</th>
                      {buyout && <th className={th}>Wendish buys? (₦ per kg)</th>}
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
                            ) : locked || invoice ? (
                              o.destination === "company_stock" ? formatMoney(o.buy_price_per_kg) : "Not bought"
                            ) : (
                              <form action={setOutputBuy.bind(null, o.id, lot.id)} className="flex flex-wrap items-center gap-2">
                                <MoneyInput
                                  name="buy_price_per_kg"
                                  defaultValue={o.buy_price_per_kg ?? ""}
                                  placeholder="Price"
                                  aria-label={`Buy price per kg for ${o.mineral?.name ?? "this mineral"}`}
                                  className={cn(inputClass, "mt-0 w-28")}
                                />
                                <Button type="submit" name="buy" value="yes" variant={o.destination === "company_stock" ? "secondary" : "ok"} small>
                                  {o.destination === "company_stock" ? "Save price" : "Buy"}
                                </Button>
                                {o.destination === "company_stock" && (
                                  <Button type="submit" name="buy" value="no" variant="danger" small title="Hand this mineral back to the customer instead">
                                    Do not buy
                                  </Button>
                                )}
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
            {!locked && !notStarted && (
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
                  <Fact label="Went in">{formatKg(check.input_kg ?? check.net_kg)}</Fact>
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

      {!ownGoods && !isVoid && !raw && (held.length > 0 || lot.collected_at) && (
        <Card
          title="Customer's goods in the shed"
          description={lot.collected_at ? "The customer has taken these goods." : "These belong to the customer and stay in customer stock until collected. Anything Wendish buys moves to Wendish stock instead."}
          className="mt-6"
        >
          {lot.collected_at ? (
            <p className="px-5 pt-5 text-[15px]">
              Collected on <span className="font-semibold">{formatDateTime(lot.collected_at)}</span>
              {lot.collected_note ? ` by ${lot.collected_note}` : ""}.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {held.map((h) => (
                <li key={`${h.state}-${h.mineral_id}`} className="flex items-center justify-between gap-3 px-5 py-3 text-[15px]">
                  <span>
                    {h.mineral_name}
                    <span className="block text-xs text-muted">{h.state === "raw" ? "Raw, waiting for separation" : "Separated, waiting to be collected"}</span>
                  </span>
                  <span className="font-display tabular font-semibold">{formatKg(h.kg)}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="border-t border-line p-5">
            <CollectedControl lotId={lot.id} collected={Boolean(lot.collected_at)} />
          </div>
        </Card>
      )}

      {!isVoid && (
        <Card title="Costs on these goods" description="Transport, loading, road fees, levies and anything else spent to get them here." className="mt-6">
          {goodsValue === 0 && costs.length === 0 ? (
            <p className="px-5 py-4 text-sm text-muted">No costs recorded yet.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {goodsValue > 0 && (
                <li className="flex items-baseline justify-between gap-3 px-5 py-3">
                  <span>
                    Goods
                    <span className="block text-xs text-muted">
                      {lot.goods_price_per_tonne != null ? `${formatMoney(lot.goods_price_per_tonne)} per tonne × ${tonnesNumber(lot.net_kg)} tonnes` : `Ore purchase ${purchase?.purchase_no ?? ""}`}
                    </span>
                  </span>
                  <span className="tabular font-semibold">{formatMoney(goodsValue)}</span>
                </li>
              )}
              {costs.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <span className="min-w-0">
                    {c.category}
                    {c.paid_to ? <span className="block truncate text-xs text-muted">Paid to {c.paid_to}</span> : null}
                  </span>
                  <span className="flex shrink-0 items-center gap-3">
                    <span className="tabular font-semibold">{formatMoney(Number(c.amount))}</span>
                    {!locked && (
                      <form action={removeLotCost.bind(null, c.id, lot.id)}>
                        <Button type="submit" variant="danger" small title="Remove this cost (kept in the audit log)">
                          Remove
                        </Button>
                      </form>
                    )}
                  </span>
                </li>
              ))}
              <li className="flex items-baseline justify-between gap-3 bg-brand/5 px-5 py-3.5">
                <span className="font-semibold">
                  Total
                  {tonnes > 0 && landed > 0 ? <span className="block text-xs font-normal text-muted">{formatMoney(landed / tonnes)} per tonne, all in</span> : null}
                </span>
                <span className="font-display tabular text-2xl font-semibold">{formatMoney(landed)}</span>
              </li>
            </ul>
          )}
          {!locked && <CostsForm lotId={lot.id} />}
        </Card>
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
          <VoidLot lotId={lot.id} what={ownGoods ? "purchase" : "delivery"} />
        </div>
      )}
    </>
  );
}
