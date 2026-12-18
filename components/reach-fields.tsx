"use client";

import { useState } from "react";
import { Landmark, Phone, Plus, Trash2 } from "lucide-react";
import { Button, inputClass } from "@/components/ui";
import type { BankAccount } from "@/lib/reach";
import { hints, patterns } from "@/lib/validation";

const banks = [
  "Access Bank", "Ecobank", "FCMB", "Fidelity Bank", "First Bank", "GTBank", "Jaiz Bank", "Keystone Bank", "Kuda", "Moniepoint",
  "OPay", "PalmPay", "Polaris Bank", "Stanbic IBTC", "Sterling Bank", "UBA", "Union Bank", "Unity Bank", "Wema Bank", "Zenith Bank",
];

type Row<T> = T & { key: number };
const removeBtn = "grid size-9 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-danger/10 hover:text-danger";

/**
 * Extra phone numbers and bank accounts, as many as needed. Used on staff and on every contact.
 * Sends `other_phones` and `bank_accounts` with the form.
 */
export function ReachFields({ phones = [], accounts = [], error }: { phones?: string[] | null; accounts?: BankAccount[] | null; error?: string }) {
  const [next, setNext] = useState(1000);
  const [phoneRows, setPhoneRows] = useState<Row<{ value: string }>[]>((phones ?? []).map((value, i) => ({ key: i, value })));
  const [accountRows, setAccountRows] = useState<Row<BankAccount>[]>((accounts ?? []).map((a, i) => ({ key: 100 + i, ...a })));
  const key = () => {
    setNext((n) => n + 1);
    return next;
  };
  const setAccount = (k: number, patch: Partial<BankAccount>) => setAccountRows((rows) => rows.map((r) => (r.key === k ? { ...r, ...patch } : r)));

  return (
    <div className="grid gap-6 sm:col-span-2">
      <input type="hidden" name="other_phones" value={JSON.stringify(phoneRows.map((r) => r.value))} />
      <input type="hidden" name="bank_accounts" value={JSON.stringify(accountRows.map(({ bank, account_number, account_name }) => ({ bank, account_number, account_name })))} />

      <fieldset>
        <legend className="flex items-center gap-2 text-sm font-medium">
          <Phone className="size-4 text-muted" aria-hidden="true" /> Other phone numbers
        </legend>
        {phoneRows.length === 0 && <p className="mt-1 text-xs text-muted">None added. Use this for a second line, WhatsApp number or a relative to call.</p>}
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">
          {phoneRows.map((r, i) => (
            <li key={r.key} className="flex items-center gap-1.5">
              <input
                type="tel"
                inputMode="tel"
                pattern={patterns.phone}
                title={hints.phone}
                value={r.value}
                onChange={(ev) => setPhoneRows((rows) => rows.map((x) => (x.key === r.key ? { ...x, value: ev.target.value } : x)))}
                placeholder="0803 123 4567"
                aria-label={`Other phone number ${i + 1}`}
                className={`${inputClass} mt-0`}
              />
              <button type="button" onClick={() => setPhoneRows((rows) => rows.filter((x) => x.key !== r.key))} aria-label={`Remove phone number ${i + 1}`} className={removeBtn}>
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        <Button type="button" variant="secondary" small className="mt-2" onClick={() => setPhoneRows((rows) => [...rows, { key: key(), value: "" }])}>
          <Plus className="size-4" aria-hidden="true" /> Add a phone number
        </Button>
      </fieldset>

      <fieldset>
        <legend className="flex items-center gap-2 text-sm font-medium">
          <Landmark className="size-4 text-muted" aria-hidden="true" /> Bank accounts
        </legend>
        {accountRows.length === 0 && <p className="mt-1 text-xs text-muted">None added. Add the account they are paid into; you can add more than one.</p>}
        <ul className="mt-2 grid gap-3">
          {accountRows.map((r, i) => (
            <li key={r.key} className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-[minmax(0,1fr)_11rem_minmax(0,1fr)_auto] sm:items-end">
              <label className="text-xs font-medium text-muted">
                Bank
                <input list="bank-names" value={r.bank} onChange={(ev) => setAccount(r.key, { bank: ev.target.value })} maxLength={80} placeholder="e.g. GTBank" className={inputClass} />
              </label>
              <label className="text-xs font-medium text-muted">
                Account number
                <input
                  inputMode="numeric"
                  value={r.account_number}
                  onChange={(ev) => setAccount(r.key, { account_number: ev.target.value.replace(/[^0-9]/g, "").slice(0, 20) })}
                  placeholder="10 digits"
                  className={`${inputClass} tabular`}
                />
              </label>
              <label className="text-xs font-medium text-muted">
                Account name
                <input value={r.account_name} onChange={(ev) => setAccount(r.key, { account_name: ev.target.value })} maxLength={120} placeholder="Name on the account" className={inputClass} />
              </label>
              <button type="button" onClick={() => setAccountRows((rows) => rows.filter((x) => x.key !== r.key))} aria-label={`Remove bank account ${i + 1}`} className={removeBtn}>
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        <datalist id="bank-names">
          {banks.map((b) => (
            <option key={b} value={b} />
          ))}
        </datalist>
        <Button type="button" variant="secondary" small className="mt-2" onClick={() => setAccountRows((rows) => [...rows, { key: key(), bank: "", account_number: "", account_name: "" }])}>
          <Plus className="size-4" aria-hidden="true" /> Add a bank account
        </Button>
      </fieldset>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
