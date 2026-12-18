"use client";

import { useRef, useState } from "react";
import { ArrowLeft, ChevronDown, Flame, Lock, PieChart } from "lucide-react";
import { ContactPicker, type ContactOption } from "@/components/contact-picker";
import { DateInput } from "@/components/date-input";
import { MoneyInput } from "@/components/money-input";
import { Button, Field, LinkButton, inputClass } from "@/components/ui";
import { useFormAction } from "@/components/use-form-action";
import { addMonthsISO, daysBetweenISO, planReturn } from "@/lib/investments";
import { cn, formatDate, formatMoney } from "@/lib/utils";
import { saveInvestment } from "./actions";

type LotOption = { id: string; lot_no: string; label: string };
type Plan = "fixed" | "profit_share" | "flexible";
type Rates = { fixed: number; fixedMin: number; flexible: number | null; wht: number };

const pct = (n: number) => `${Number(n.toFixed(2)).toLocaleString("en-NG")}%`;
const monthsText = (n: number) => `${n} ${n === 1 ? "month" : "months"}`;
const steps = ["Plan", "How long", "Investor and amount", "Summary"];

export function InvestmentForm({ contacts, lots, today, rates }: { contacts: ContactOption[]; lots: LotOption[]; today: string; rates: Rates }) {
  const { state, pending, onSubmit } = useFormAction(saveInvestment);
  const e = state.fieldErrors ?? {};
  const form = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState(0);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [months, setMonths] = useState<number | null>(null);
  const [amount, setAmount] = useState("");
  const [start, setStart] = useState(today);
  const [investor, setInvestor] = useState("");
  const [agree, setAgree] = useState(false);
  const [problem, setProblem] = useState("");
  // The fixed plan is a range: the rate agreed with this investor, starting at the top of it.
  const range = rates.fixedMin < rates.fixed;
  const [rate, setRate] = useState(rates.fixed);

  const plans = [
    {
      key: "fixed" as const,
      icon: Lock,
      title: "Fixed rate",
      rate: range ? `${pct(rates.fixedMin)} to ${pct(rates.fixed)} a year` : `${pct(rates.fixed)} a year`,
      text: range ? "The rate is agreed with each investor inside this range, then split by the months invested. Locked until maturity." : "A set return, split by the months invested. Locked until maturity.",
      tag: "Steady",
      tone: "bg-brand/10 text-brand",
    },
    {
      key: "profit_share" as const,
      icon: PieChart,
      title: "Profit sharing",
      rate: "A share of the profit",
      text: "The return depends on what Wendish makes. The share is announced when profit is declared.",
      tag: "Depends on profit",
      tone: "bg-leaf/15 text-ok",
    },
    {
      key: "flexible" as const,
      icon: Flame,
      title: "Flexible",
      rate: rates.flexible ? `${pct(rates.flexible)} a year today` : "Rate set by market forces",
      text: "The rate is set by market forces and can change, up or down, during the term.",
      tag: "High risk, high reward",
      tone: "bg-warn/15 text-warn",
    },
  ];
  const chosen = plans.find((p) => p.key === plan);

  const value = Number(amount) || 0;
  const end = months ? addMonthsISO(start, months) : "";
  const days = end ? daysBetweenISO(start, end) : 0;
  const fixed = months ? planReturn({ amount: value, ratePa: rate, months, whtPct: rates.wht }) : null;
  const flex = months && rates.flexible ? planReturn({ amount: value, ratePa: rates.flexible, months, whtPct: rates.wht }) : null;

  function next() {
    setProblem("");
    if (step === 0 && !plan) return setProblem("Choose a plan to continue.");
    if (step === 1 && !months) return setProblem("Choose how many months.");
    if (step === 1 && plan === "fixed" && !(rate >= rates.fixedMin && rate <= rates.fixed)) return setProblem(`The rate must be between ${pct(rates.fixedMin)} and ${pct(rates.fixed)} a year.`);
    if (step === 2) {
      const data = form.current ? new FormData(form.current) : null;
      const picked = contacts.find((c) => c.id === data?.get("investor_id"))?.name ?? String(data?.get("investor_id_new") ?? "");
      if (!picked.trim()) return setProblem("Type the investor's name, or pick them from your contacts.");
      if (!(value > 0)) return setProblem("Enter the amount invested.");
      if (!start) return setProblem("Enter the start date.");
      setInvestor(picked.trim());
    }
    setStep((s) => Math.min(s + 1, steps.length - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  const back = () => {
    setProblem("");
    setStep((s) => Math.max(s - 1, 0));
  };

  const serverError = state.error ? (Object.values(e).flat()[0] ?? state.error) : "";

  return (
    <form ref={form} onSubmit={onSubmit} noValidate className="mx-auto max-w-2xl">
      <input type="hidden" name="plan" value={plan ?? ""} />
      <input type="hidden" name="term_months" value={months ?? ""} />
      <input type="hidden" name="rate_pa" value={rate} />

      {/* Where you are in the four steps. */}
      <div className="mb-5 flex items-center gap-3">
        {step > 0 ? (
          <button type="button" onClick={back} aria-label="Back" className="grid size-9 shrink-0 place-items-center rounded-xl border border-line bg-surface text-ink transition hover:border-brand/50">
            <ArrowLeft className="size-4" aria-hidden="true" />
          </button>
        ) : null}
        <ol className="flex flex-1 gap-1.5" aria-label="Steps">
          {steps.map((label, i) => (
            <li key={label} className="flex-1" aria-current={i === step ? "step" : undefined}>
              <span className={cn("block h-1.5 rounded-full transition-colors", i <= step ? "bg-brand" : "bg-line")} />
              <span className={cn("mt-1.5 hidden text-xs sm:block", i === step ? "font-semibold text-ink" : "text-muted")}>{label}</span>
            </li>
          ))}
        </ol>
      </div>

      {/* Step 1: the plan. */}
      <section hidden={step !== 0}>
        <h2 className="font-display text-2xl font-semibold">Which plan?</h2>
        <div className="mt-4 grid gap-3">
          {plans.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => {
                setPlan(p.key);
                setProblem("");
              }}
              aria-pressed={plan === p.key}
              className={cn(
                "flex items-start gap-4 rounded-2xl border-2 bg-surface p-4 text-left transition",
                plan === p.key ? "border-brand shadow-lg shadow-brand/15" : "border-line hover:border-brand/40",
              )}
            >
              <span className={cn("grid size-12 shrink-0 place-items-center rounded-2xl", p.tone)}>
                <p.icon className="size-6" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <span className="font-display text-lg font-semibold">{p.title}</span>
                  <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", p.tone)}>{p.tag}</span>
                </span>
                <span className="mt-0.5 block text-[15px] font-semibold text-brand">{p.rate}</span>
                <span className="mt-1 block text-sm text-muted">{p.text}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Step 2: how long. */}
      <section hidden={step !== 1}>
        <h2 className="font-display text-2xl font-semibold">How long are they investing for?</h2>
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => {
                setMonths(n);
                setProblem("");
              }}
              aria-pressed={months === n}
              className={cn(
                "rounded-2xl border-2 bg-surface px-2 py-3.5 text-[15px] transition",
                months === n ? "border-brand bg-brand/8 font-semibold text-brand" : "border-line text-muted hover:border-brand/40",
              )}
            >
              <span className={cn("font-semibold", months !== n && "text-ink")}>{n}</span> {n === 1 ? "Month" : "Months"}
            </button>
          ))}
        </div>
        {plan === "fixed" && (
          <div className="mt-4 rounded-2xl border border-line bg-surface p-4">
            {range && (
              <>
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="rate-range" className="text-sm font-semibold">
                    Rate agreed with this investor
                  </label>
                  <span className="flex items-center gap-1.5">
                    <input
                      type="number"
                      inputMode="decimal"
                      aria-label="Rate, percent a year"
                      min={rates.fixedMin}
                      max={rates.fixed}
                      step="0.5"
                      value={rate}
                      onChange={(ev) => setRate(Number(ev.target.value))}
                      onBlur={() => setRate((r) => Math.min(rates.fixed, Math.max(rates.fixedMin, Number.isFinite(r) ? r : rates.fixed)))}
                      className={cn(inputClass, "mt-0 w-20 px-2.5 py-1.5 text-right font-semibold")}
                    />
                    <span className="whitespace-nowrap text-sm text-muted">% a year</span>
                  </span>
                </div>
                <input
                  id="rate-range"
                  type="range"
                  min={rates.fixedMin}
                  max={rates.fixed}
                  step="0.5"
                  value={Math.min(rates.fixed, Math.max(rates.fixedMin, rate))}
                  onChange={(ev) => setRate(Number(ev.target.value))}
                  className="mt-3 w-full accent-[var(--brand)]"
                />
                <p className="flex justify-between text-xs text-muted">
                  <span>{pct(rates.fixedMin)}</span>
                  <span>{pct(rates.fixed)}</span>
                </p>
              </>
            )}
            <p className={cn("rounded-xl bg-brand/8 px-3 py-2.5 text-sm", range && "mt-3")}>
              {months ? (
                <>
                  <span className="font-semibold">{monthsText(months)}</span> at {pct(rate)} a year is <span className="font-semibold">{pct((rate * months) / 12)}</span> for the term ({pct(rate / 12)} a month).
                </>
              ) : (
                <>
                  The yearly rate of {pct(rate)} is split by the months chosen: {pct(rate / 12)} for each month.
                </>
              )}
            </p>
          </div>
        )}
      </section>

      {/* Step 3: who and how much. */}
      <section hidden={step !== 2}>
        <h2 className="font-display text-2xl font-semibold">Who is investing, and how much?</h2>
        <div className="mt-4 grid gap-4 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-2 sm:p-5">
          <div className="sm:col-span-2">
            <ContactPicker name="investor_id" label="Investor" role="investor" required contacts={contacts} error={e.investor_id?.[0]} hint="Type a new name and they are added to your contacts when you save." />
          </div>
          <Field label="Amount invested (₦)" required error={e.amount?.[0]}>
            <MoneyInput name="amount" required value={amount} onValueChange={setAmount} className={cn(inputClass, "text-lg font-semibold")} />
          </Field>
          <Field label="Starts on" required error={e.start_date?.[0]}>
            <DateInput name="start_date" required value={start} onChange={(ev) => setStart(ev.target.value)} className={inputClass} />
          </Field>
          <Field label="What it is for" error={e.purpose?.[0]} wide>
            <input name="purpose" maxLength={300} placeholder="Optional, e.g. Buying tin ore from the Bukuru site" className={inputClass} />
          </Field>
          <details className="group sm:col-span-2">
            <summary className="flex cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-brand">
              More: goods this money is for, and notes
              <ChevronDown className="size-4 transition group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="mt-3 grid gap-4">
              {lots.length > 0 && (
                <ul className="grid max-h-56 gap-2 overflow-y-auto sm:grid-cols-2">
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
              <Field label="Notes" error={e.notes?.[0]}>
                <input name="notes" maxLength={400} className={inputClass} />
              </Field>
            </div>
          </details>
        </div>
      </section>

      {/* Step 4: the summary, then agree. */}
      <section hidden={step !== 3}>
        <h2 className="font-display text-2xl font-semibold">Plan summary</h2>
        {chosen && months && (
          <>
            <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-surface">
              <dl className="divide-y divide-line/60 px-5 text-[15px]">
                <Line label="Plan" value={chosen.title} />
                <Line label="Investor" value={investor} />
                <Line label="Duration" value={`${monthsText(months)} (${days} days)`} />
                <Line label="Starts" value={formatDate(start)} />
                <Line label="Maturity date" value={formatDate(end)} />
                <Line label="Total investment" value={formatMoney(value)} />
                {plan === "fixed" && fixed && (
                  <>
                    <Line label="Interest" chip={`${pct(fixed.termPct)} · ${pct(rate)} a year`} value={formatMoney(fixed.interest)} />
                    {rates.wht > 0 && <Line label="Withholding tax" chip={pct(rates.wht)} chipTone="warn" value={`− ${formatMoney(fixed.wht)}`} />}
                  </>
                )}
                {plan === "flexible" && (
                  <Line label="Rate" chip="Can change" chipTone="warn" value={rates.flexible ? `${pct(rates.flexible)} a year today` : "Set by market forces"} />
                )}
                {plan === "profit_share" && <Line label="Return" value="A share of the profit" />}
              </dl>
              <div className="border-t border-line bg-surface-2 px-5 py-5 text-center">
                {plan === "fixed" && fixed ? (
                  <>
                    <p className="text-sm text-muted">Total expected returns</p>
                    <p className="font-display tabular mt-1 text-[2rem] font-semibold leading-none sm:text-4xl">{formatMoney(fixed.total)}</p>
                    <p className="mt-2 text-xs text-muted">Paid on {formatDate(end)}: the investment plus interest{rates.wht > 0 ? " after tax" : ""}.</p>
                  </>
                ) : plan === "profit_share" ? (
                  <>
                    <p className="font-display text-lg font-semibold">Return announced when profit is declared</p>
                    <p className="mx-auto mt-1.5 max-w-md text-sm text-muted">
                      There is no figure yet. When Wendish names the profit, the investor&apos;s share is added to this investment and they are notified.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm text-muted">{flex ? "Estimate at today's rate" : "No rate named yet"}</p>
                    <p className="font-display tabular mt-1 text-[2rem] font-semibold leading-none sm:text-4xl">{flex ? formatMoney(flex.total) : formatMoney(value)}</p>
                    <p className="mx-auto mt-2 max-w-md text-xs text-warn">
                      High risk, high reward. The rate is set by market forces and can go up or down, so the final return may be more or less than this.
                    </p>
                  </>
                )}
              </div>
            </div>

            <details className="group mt-3 rounded-2xl border border-line bg-surface px-5 py-3.5">
              <summary className="flex cursor-pointer list-none items-center justify-between text-[15px] font-semibold text-brand">
                How is this calculated?
                <ChevronDown className="size-4 transition group-open:rotate-180" aria-hidden="true" />
              </summary>
              <div className="mt-2 space-y-1.5 text-sm text-muted">
                {plan === "fixed" && fixed ? (
                  <>
                    <p>
                      {pct(rate)} a year ÷ 12 = {pct(fixed.monthlyPct)} a month. For {monthsText(months)}: {pct(fixed.termPct)}.
                    </p>
                    <p>
                      {formatMoney(value)} × {pct(fixed.termPct)} = {formatMoney(fixed.interest)} interest.
                    </p>
                    {rates.wht > 0 && (
                      <p>
                        Withholding tax: {pct(rates.wht)} of the interest = {formatMoney(fixed.wht)}.
                      </p>
                    )}
                    <p>
                      {formatMoney(value)} + {formatMoney(fixed.interest)}
                      {rates.wht > 0 ? ` − ${formatMoney(fixed.wht)}` : ""} = {formatMoney(fixed.total)}.
                    </p>
                  </>
                ) : plan === "profit_share" ? (
                  <p>The share depends on the profit Wendish declares for the period. It is entered on the investment when it is known, and the investment is handed back at maturity.</p>
                ) : flex ? (
                  <p>
                    At today&apos;s rate of {pct(rates.flexible ?? 0)} a year for {monthsText(months)}: {formatMoney(flex.interest)} interest
                    {rates.wht > 0 ? `, less ${pct(rates.wht)} withholding tax (${formatMoney(flex.wht)})` : ""}. The rate can change, so this is only a guide.
                  </p>
                ) : (
                  <p>The rate is set by market forces and no rate is entered for today. The return is recorded on the investment when it is known.</p>
                )}
              </div>
            </details>

            <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-2xl border border-line bg-surface-2 px-5 py-4 text-[15px]">
              <input type="checkbox" name="agree" checked={agree} onChange={(ev) => setAgree(ev.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[var(--brand)]" />
              <span>The investor has read, understood and agreed to these terms{plan !== "profit_share" ? ", and that the money can't be withdrawn before maturity" : ""}.</span>
            </label>
          </>
        )}
      </section>

      {(problem || serverError) && (
        <p role="alert" className="mt-4 text-sm font-medium text-danger">
          {problem || serverError}
        </p>
      )}

      <div className="mt-6 flex flex-col gap-2.5 sm:flex-row-reverse">
        {step < steps.length - 1 ? (
          <Button type="button" onClick={next} className="w-full justify-center py-3 text-base sm:w-auto sm:min-w-44">
            Continue
          </Button>
        ) : (
          <Button type="submit" disabled={pending || !agree} className="w-full justify-center py-3 text-base sm:w-auto sm:min-w-44">
            {pending ? "Saving…" : "Create investment"}
          </Button>
        )}
        <LinkButton href="/investors" variant="secondary" className="w-full justify-center sm:w-auto">
          Cancel
        </LinkButton>
      </div>
    </form>
  );
}

function Line({ label, value, chip, chipTone = "brand" }: { label: string; value: string; chip?: string; chipTone?: "brand" | "warn" }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <dt className="flex flex-wrap items-center gap-2 text-muted">
        {label}
        {chip && <span className={cn("rounded-md px-1.5 py-0.5 text-xs font-semibold", chipTone === "warn" ? "bg-warn/15 text-warn" : "bg-brand/10 text-brand")}>{chip}</span>}
      </dt>
      <dd className="tabular min-w-0 break-words text-right font-semibold">{value}</dd>
    </div>
  );
}
