"use client";

import { useRef, useState } from "react";
import { BadgeCheck, HardHat } from "lucide-react";
import { MoneyInput } from "@/components/money-input";
import { Button, Field, FormSection, LinkButton, inputClass } from "@/components/ui";
import { useFormAction } from "@/components/use-form-action";
import type { Staff } from "@/lib/types";
import { formatMoney } from "@/lib/utils";
import { hints, patterns } from "@/lib/validation";
import { addLabourEntry, paySalary, saveStaff } from "./actions";
import { DateInput } from "@/components/date-input";
import { ReachFields } from "@/components/reach-fields";

const methods = (
  <>
    <option value="cash">Cash</option>
    <option value="transfer">Bank transfer</option>
    <option value="pos">POS</option>
    <option value="cheque">Cheque</option>
    <option value="other">Other</option>
  </>
);

export function StaffForm({ staff }: { staff?: Staff }) {
  const { state, pending, onSubmit } = useFormAction(saveStaff.bind(null, staff?.id ?? null));
  const e = state.fieldErrors ?? {};
  return (
    <form onSubmit={onSubmit} className="flex max-w-3xl flex-col gap-6">
      <FormSection icon={BadgeCheck} tone="slate" title="Permanent staff" description="Someone on a monthly salary.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" required error={e.full_name?.[0]}>
            <input name="full_name" required minLength={2} maxLength={160} pattern={patterns.name} title={hints.name} defaultValue={staff?.full_name ?? ""} placeholder="e.g. Ibrahim Sani" className={inputClass} />
          </Field>
          <Field label="Job" error={e.job_title?.[0]}>
            <input name="job_title" maxLength={120} defaultValue={staff?.job_title ?? ""} placeholder="e.g. Shed supervisor" className={inputClass} />
          </Field>
          <Field label="Monthly salary (₦)" required error={e.monthly_salary?.[0]}>
            <MoneyInput name="monthly_salary" required defaultValue={staff?.monthly_salary ?? ""} className={inputClass} />
          </Field>
          <Field label="Main phone" error={e.phone?.[0]}>
            <input name="phone" type="tel" inputMode="tel" pattern={patterns.phone} title={hints.phone} defaultValue={staff?.phone ?? ""} placeholder="0803 123 4567" className={inputClass} />
          </Field>
          <Field label="Started on" error={e.start_date?.[0]}>
            <DateInput name="start_date" defaultValue={staff?.start_date ?? ""} className={inputClass} />
          </Field>
          <Field label="Notes" error={e.notes?.[0]}>
            <input name="notes" maxLength={500} defaultValue={staff?.notes ?? ""} className={inputClass} />
          </Field>
          <ReachFields phones={staff?.other_phones} accounts={staff?.bank_accounts} error={e.other_phones?.[0] ?? e.bank_accounts?.[0]} />
          {staff && (
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" name="active" defaultChecked={staff.active} className="size-4 accent-[var(--brand)]" />
              Still works here (untick when they leave; their pay history is kept)
            </label>
          )}
        </div>
      </FormSection>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : staff ? "Save changes" : "Add staff"}
        </Button>
        <LinkButton href={staff ? `/payroll/staff/${staff.id}` : "/payroll"} variant="secondary">
          Cancel
        </LinkButton>
        {state.error && !Object.keys(e).length && (
          <p role="alert" className="text-sm text-danger">
            {state.error}
          </p>
        )}
      </div>
    </form>
  );
}

export function SalaryForm({ staffId, today, salary, owedThisMonth }: { staffId: string; today: string; salary: number; owedThisMonth: number }) {
  const ref = useRef<HTMLFormElement>(null);
  const [amount, setAmount] = useState("");
  const { state, pending, onSubmit } = useFormAction(paySalary.bind(null, staffId), () => {
    ref.current?.reset();
    setAmount("");
  }, (fd) => ({
    title: "Record this salary payment?",
    body: "It is counted as money out for the month chosen.",
    details: [{ label: "Amount", value: formatMoney(Number(String(fd.get("amount") ?? "").replace(/,/g, "") || 0)) }],
    yes: "Yes, record it",
  }));
  const e = state.fieldErrors ?? {};
  return (
    <form ref={ref} onSubmit={onSubmit} className="grid gap-4 p-5">
      <div className="grid grid-cols-2 gap-3">
        <Field label="For the month" required error={e.period?.[0]}>
          <input name="period" type="month" required max={today.slice(0, 7)} defaultValue={today.slice(0, 7)} className={inputClass} />
        </Field>
        <Field label="Type" required error={e.kind?.[0]}>
          <select name="kind" defaultValue="salary" className={inputClass}>
            <option value="salary">Salary</option>
            <option value="advance">Advance</option>
            <option value="bonus">Bonus</option>
          </select>
        </Field>
      </div>
      <Field label="Amount (₦)" required error={e.amount?.[0]} hint={`Monthly salary is ${formatMoney(salary)}.`}>
        <span className="relative block">
          <MoneyInput name="amount" required value={amount} onValueChange={setAmount} className={`${inputClass} pr-28`} />
          {owedThisMonth > 0 && (
            <button type="button" onClick={() => setAmount(String(owedThisMonth))} className="absolute right-1.5 top-3 rounded-lg bg-brand/10 px-2.5 py-1.5 text-xs font-semibold text-brand hover:bg-brand/20">
              Pay balance
            </button>
          )}
        </span>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date paid" required error={e.payment_date?.[0]}>
          <DateInput name="payment_date" required max={today} defaultValue={today} className={inputClass} />
        </Field>
        <Field label="How it was paid" required error={e.method?.[0]}>
          <select name="method" defaultValue="transfer" className={inputClass}>
            {methods}
          </select>
        </Field>
      </div>
      <Field label="Reference" error={e.reference?.[0]}>
        <input name="reference" maxLength={80} className={inputClass} />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="ok" disabled={pending}>
          {pending ? "Saving…" : "Record pay"}
        </Button>
        <p role="status" className={state.error ? "text-sm text-danger" : "text-sm text-ok"}>
          {state.error && !Object.keys(e).length ? state.error : state.ok ? "Recorded." : ""}
        </p>
      </div>
    </form>
  );
}

const commonTasks = ["Separation", "Offloading truck", "Loading truck", "Bagging", "Sorting", "Washing ore", "Cleaning the shed", "Security", "Machine operator", "Errand or purchase", "Repairs and maintenance"];

/** One line in the daily register. After saving, the date and task stay so the next person is quick to add. */
export function LabourForm({ date, today, now, lots, knownNames, payers, me }: { date: string; today: string; now: string; lots: { id: string; lot_no: string }[]; knownNames: string[]; payers: string[]; me: string }) {
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [task, setTask] = useState("Separation");
  const [basis, setBasis] = useState<"tonne" | "fixed">("tonne");
  const [rate, setRate] = useState("");
  const [tonnes, setTonnes] = useState("");
  const wage = basis === "tonne" ? Math.round(Number(rate || 0) * Number(tonnes || 0) * 100) / 100 : 0;
  const { state, pending, onSubmit } = useFormAction(addLabourEntry, () => {
    setTonnes("");
    setName("");
    setPhone("");
    nameRef.current?.focus();
  });
  const e = state.fieldErrors ?? {};
  return (
    <form onSubmit={onSubmit}>
      <FormSection icon={HardHat} tone="copper" title="Add to the register" description="One line per person, per job, whether or not it is for a delivery. The time you save it is stamped on the entry.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Name" required error={e.worker_name?.[0]}>
            <input ref={nameRef} name="worker_name" required minLength={2} maxLength={160} pattern={patterns.name} title={hints.name} list="known-workers" value={name} onChange={(ev) => setName(ev.target.value)} placeholder="e.g. Yakubu Musa" className={inputClass} />
            <datalist id="known-workers">
              {knownNames.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </Field>
          <Field label="Paid for" required error={task === "other" ? undefined : e.task?.[0]}>
            <select name="task" required value={task} onChange={(ev) => setTask(ev.target.value)} className={inputClass}>
              <option value="">Choose the job…</option>
              {commonTasks.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
              <option value="other">Other (type it)</option>
            </select>
          </Field>
          {task === "other" && (
            <Field label="Other job" required error={e.task?.[0]}>
              <input name="task_other" required minLength={2} maxLength={200} autoFocus placeholder="e.g. Fixing the gate, errand to town" className={inputClass} />
            </Field>
          )}
          <Field label="Paid by the" required>
            <span className="mt-1.5 grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface/80 p-1">
              {(
                [
                  ["tonne", "Tonne"],
                  ["fixed", "Fixed amount"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setBasis(key)}
                  aria-pressed={basis === key}
                  className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${basis === key ? "bg-brand text-white shadow" : "text-muted hover:text-ink"}`}
                >
                  {label}
                </button>
              ))}
            </span>
            <input type="hidden" name="pay_basis" value={basis} />
          </Field>
          {basis === "tonne" ? (
            <>
              <Field label="Rate per tonne (₦)" required error={e.rate_per_tonne?.[0]} hint="Today's rate. It can change from job to job.">
                <MoneyInput name="rate_per_tonne" required value={rate} onValueChange={setRate} className={inputClass} />
              </Field>
              <Field label="Tonnes" required error={e.tonnes?.[0]}>
                <input
                  name="tonnes"
                  type="number"
                  inputMode="decimal"
                  required
                  min="0.001"
                  step="0.001"
                  value={tonnes}
                  onChange={(ev) => setTonnes(ev.target.value)}
                  placeholder="e.g. 4.5"
                  className={inputClass}
                />
              </Field>
              <Field label="Wage" error={e.amount?.[0]}>
                <span className="font-display tabular mt-1.5 flex h-[46px] items-center rounded-xl border border-ok/30 bg-ok/8 px-3.5 text-lg font-semibold text-ok">
                  {wage > 0 ? `₦${wage.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "₦0.00"}
                </span>
                <span className="mt-1 block text-xs text-muted">
                  {wage > 0 ? `${Number(tonnes).toLocaleString("en-NG")} t × ₦${Number(rate).toLocaleString("en-NG")}` : "Rate × tonnes"}
                </span>
              </Field>
            </>
          ) : (
            <Field label="Amount (₦)" required error={e.amount?.[0]}>
              <MoneyInput name="amount" required className={inputClass} />
            </Field>
          )}
          <Field label="How it was paid" required error={e.method?.[0]}>
            <select name="method" defaultValue="cash" className={inputClass}>
              {methods}
            </select>
          </Field>
          <Field label="Work date" required error={e.work_date?.[0]}>
            <DateInput name="work_date" required max={today} defaultValue={date} className={inputClass} />
          </Field>
          <Field label="Time in" error={e.time_in?.[0]}>
            <input name="time_in" type="time" defaultValue={date === today ? now : ""} className={inputClass} />
          </Field>
          <Field label="Time out" error={e.time_out?.[0]}>
            <input name="time_out" type="time" className={inputClass} />
          </Field>
          <Field label="Paid by" error={e.paid_by?.[0]} hint="Who handed over the money.">
            <input name="paid_by" maxLength={160} list="payers" defaultValue={me} className={inputClass} />
            <datalist id="payers">
              {payers.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </Field>
          <Field label="Goods in (optional)" error={e.lot_id?.[0]} hint="Leave as it is when the job has nothing to do with a delivery.">
            <select name="lot_id" defaultValue="" className={inputClass}>
              <option value="">Not tied to a delivery</option>
              {lots.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.lot_no}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Phone" error={e.phone?.[0]}>
            <input name="phone" type="tel" inputMode="tel" pattern={patterns.phone} title={hints.phone} value={phone} onChange={(ev) => setPhone(ev.target.value)} className={inputClass} />
          </Field>
          <Field label="Note" error={e.notes?.[0]} wide>
            <input name="notes" maxLength={300} className={inputClass} />
          </Field>
          <div className="flex items-end gap-3">
            <Button type="submit" variant="ok" disabled={pending} className="w-full sm:w-auto">
              {pending ? "Saving…" : "Add to register"}
            </Button>
          </div>
        </div>
        <p role="status" className={`mt-3 text-sm ${state.error ? "text-danger" : "text-ok"}`}>
          {state.error && !Object.keys(e).length ? state.error : state.ok ? "Added. Enter the next person." : ""}
        </p>
      </FormSection>
    </form>
  );
}
