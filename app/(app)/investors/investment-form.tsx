"use client";

import { useMemo, useState } from "react";
import { CalendarClock, HandCoins, Link2, UserRound } from "lucide-react";
import { MoneyInput } from "@/components/money-input";
import { Button, Field, FormSection, LinkButton, inputClass } from "@/components/ui";
import { useFormAction } from "@/components/use-form-action";
import { buildSchedule } from "@/lib/investments";
import type { PayoutFrequency, RatePeriod } from "@/lib/types";
import { cn, formatDate, formatMoney } from "@/lib/utils";
import { hints, patterns } from "@/lib/validation";
import { saveInvestment } from "./actions";

type LotOption = { id: string; lot_no: string; label: string };

export function InvestmentForm({ investors, lots, today }: { investors: { id: string; name: string }[]; lots: LotOption[]; today: string }) {
  const { state, pending, onSubmit } = useFormAction(saveInvestment);
  const e = state.fieldErrors ?? {};
  const [investor, setInvestor] = useState(investors.length ? "" : "new");
  const [amount, setAmount] = useState("");
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState("");
  const [returnType, setReturnType] = useState<"fixed_rate" | "profit_share" | "flexible">("fixed_rate");
  const [rate, setRate] = useState("");
  const [ratePeriod, setRatePeriod] = useState<RatePeriod>("per_month");
  const [frequency, setFrequency] = useState<PayoutFrequency>("monthly");

  // The payout dates, worked out as the form is filled in.
  const schedule = useMemo(
    () =>
      returnType === "fixed_rate" && Number(amount) > 0 && Number(rate) > 0 && end > start
        ? buildSchedule({ amount: Number(amount), start, end, ratePct: Number(rate), ratePeriod, frequency })
        : [],
    [returnType, amount, rate, start, end, ratePeriod, frequency],
  );
  const totalReturn = schedule.reduce((sum, l) => sum + l.amount_due, 0);

  return (
    <form onSubmit={onSubmit} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex flex-col gap-6">
        <FormSection icon={UserRound} tone="plum" title="The investor">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Investor" required error={e.investor_id?.[0]} wide={investor !== "new"}>
              <select name="investor_id" required value={investor} onChange={(ev) => setInvestor(ev.target.value)} className={inputClass}>
                <option value="">Choose…</option>
                {investors.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
                <option value="new">Someone new (type the name)</option>
              </select>
            </Field>
            {investor === "new" && (
              <Field label="Investor name" required error={e.investor_name?.[0]} hint="Saved under Contacts as an Investor.">
                <input name="investor_name" required minLength={2} maxLength={160} pattern={patterns.name} title={hints.name} placeholder="e.g. Alhaji Sule Ventures" className={inputClass} />
              </Field>
            )}
          </div>
        </FormSection>

        <FormSection icon={HandCoins} tone="brass" title="The money" description="An invoice for this amount is created for the investor straight away.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Amount invested (₦)" required error={e.amount?.[0]} wide>
              <MoneyInput name="amount" required value={amount} onValueChange={setAmount} className={cn(inputClass, "text-lg font-semibold")} />
            </Field>
            <Field label="Starts on" required error={e.start_date?.[0]}>
              <input name="start_date" type="date" required value={start} onChange={(ev) => setStart(ev.target.value)} className={inputClass} />
            </Field>
            <Field label="Ends on" required={returnType === "fixed_rate"} error={e.end_date?.[0]} hint={returnType === "fixed_rate" ? "The day the money is due back." : "Leave empty if it is open-ended."}>
              <input name="end_date" type="date" required={returnType === "fixed_rate"} min={start} value={end} onChange={(ev) => setEnd(ev.target.value)} className={inputClass} />
            </Field>
            <Field label="What it is for" error={e.purpose?.[0]} wide>
              <input name="purpose" maxLength={300} placeholder="e.g. Buying tin ore from the Bukuru site" className={inputClass} />
            </Field>
          </div>
        </FormSection>

        <FormSection icon={CalendarClock} tone="ok" title="What the investor gets back">
          <div className="grid gap-3 sm:grid-cols-3">
            {(
              [
                ["fixed_rate", "A fixed rate", "A set percentage of the amount, whatever the goods make."],
                ["profit_share", "A share of the profit", "A percentage of the profit. You enter each payout when the profit is known."],
                ["flexible", "Flexible", "Nothing is fixed now. The profit is recorded at the end, when you know what was made."],
              ] as const
            ).map(([value, title, hint]) => (
              <label key={value} className={cn("flex cursor-pointer gap-3 rounded-2xl border p-3.5 transition", returnType === value ? "border-brand bg-brand/8" : "border-line")}>
                <input type="radio" name="return_type" value={value} checked={returnType === value} onChange={() => setReturnType(value)} className="mt-1 size-4 accent-[var(--brand)]" />
                <span>
                  <span className="block text-sm font-semibold">{title}</span>
                  <span className="block text-xs text-muted">{hint}</span>
                </span>
              </label>
            ))}
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {returnType === "fixed_rate" ? (
              <>
                <Field label="Rate (%)" required error={e.rate_pct?.[0]}>
                  <input name="rate_pct" type="number" inputMode="decimal" min="0.001" max="1000" step="0.001" required value={rate} onChange={(ev) => setRate(ev.target.value)} className={inputClass} />
                </Field>
                <Field label="The rate is" required>
                  <select name="rate_period" value={ratePeriod} onChange={(ev) => setRatePeriod(ev.target.value as RatePeriod)} className={inputClass}>
                    <option value="per_week">Per week</option>
                    <option value="per_month">Per month</option>
                    <option value="per_annum">Per year</option>
                    <option value="whole_term">For the whole term</option>
                  </select>
                </Field>
              </>
            ) : returnType === "profit_share" ? (
              <Field label="Share of profit (%)" required error={e.profit_share_pct?.[0]}>
                <input name="profit_share_pct" type="number" inputMode="decimal" min="0.01" max="100" step="0.01" required className={inputClass} />
              </Field>
            ) : (
              <Field label="Estimated profit (₦)" error={e.estimated_profit?.[0]} hint="Optional. A rough figure for now; the real one is recorded at the end." wide>
                <MoneyInput name="estimated_profit" className={inputClass} />
              </Field>
            )}
            {returnType !== "flexible" && (
              <Field label="Paid" required error={e.payout_frequency?.[0]}>
                <select name="payout_frequency" value={frequency} onChange={(ev) => setFrequency(ev.target.value as PayoutFrequency)} className={inputClass}>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="at_maturity">Once, at the end</option>
                </select>
              </Field>
            )}
            {returnType === "flexible" && <input type="hidden" name="payout_frequency" value="at_maturity" />}
          </div>
        </FormSection>

        <FormSection icon={Link2} tone="sky" title="Goods this money is for" description="Tick the deliveries this investment funded. You can leave it empty.">
          {lots.length === 0 ? (
            <p className="text-sm text-muted">No goods received yet. The investment can still be saved.</p>
          ) : (
            <ul className="grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2">
              {lots.map((l) => (
                <li key={l.id}>
                  <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-line p-3 text-sm transition has-checked:border-brand has-checked:bg-brand/8">
                    <input type="checkbox" name="lots" value={l.id} className="size-4 accent-[var(--brand)]" />
                    <span className="min-w-0">
                      <span className="block font-semibold">{l.lot_no}</span>
                      <span className="block truncate text-xs text-muted">{l.label}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4">
            <Field label="Notes" error={e.notes?.[0]}>
              <input name="notes" maxLength={500} className={inputClass} />
            </Field>
          </div>
        </FormSection>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save investment and create invoice"}
          </Button>
          <LinkButton href="/investors" variant="secondary">
            Cancel
          </LinkButton>
          {state.error && !Object.keys(e).length && (
            <p role="alert" className="text-sm text-danger">
              {state.error}
            </p>
          )}
        </div>
      </div>

      {/* What the agreement works out to, before it is saved. */}
      <aside className="side-glass rounded-2xl border border-white/10 p-5 text-side-ink shadow-xl shadow-brand/20 lg:sticky lg:top-24">
        <p className="text-xs text-side-muted">Payouts on this agreement</p>
        {returnType === "flexible" ? (
          <p className="mt-3 text-sm">Flexible: nothing is fixed now. When the goods are sold and you know the profit, record it on the investment page and pay it out.</p>
        ) : returnType === "profit_share" ? (
          <p className="mt-3 text-sm">A profit share has no fixed dates. Add each payout on the investment page when the profit is known.</p>
        ) : schedule.length === 0 ? (
          <p className="mt-3 text-sm">Enter the amount, the rate and both dates to see the payout dates.</p>
        ) : (
          <>
            <p className="font-display tabular mt-1 text-3xl font-semibold text-white">{formatMoney(totalReturn)}</p>
            <p className="text-xs text-side-muted">
              in {schedule.length} {schedule.length === 1 ? "payout" : "payouts"}, on top of the {formatMoney(Number(amount))} handed back at the end
            </p>
            <ul className="mt-4 max-h-72 space-y-1.5 overflow-y-auto pr-1 text-sm">
              {schedule.map((l) => (
                <li key={l.due_date} className="side-tile flex items-center justify-between gap-3 rounded-xl px-3 py-2">
                  <span>{formatDate(l.due_date)}</span>
                  <span className="tabular font-semibold text-white">{formatMoney(l.amount_due)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </aside>
    </form>
  );
}
