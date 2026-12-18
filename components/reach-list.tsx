import { Landmark, Phone } from "lucide-react";
import type { BankAccount } from "@/lib/reach";

/** Every phone number and bank account on record for a person, for reading. */
export function ReachList({ phone, otherPhones, accounts }: { phone: string | null; otherPhones?: string[] | null; accounts?: BankAccount[] | null }) {
  const phones = [phone, ...(otherPhones ?? [])].filter(Boolean) as string[];
  const banks = accounts ?? [];
  return (
    <div className="grid gap-5 p-5 sm:grid-cols-2">
      <div>
        <p className="flex items-center gap-2 text-xs font-medium text-muted">
          <Phone className="size-3.5" aria-hidden="true" /> Phone numbers
        </p>
        {phones.length === 0 ? (
          <p className="mt-1.5 text-sm text-muted">None on record.</p>
        ) : (
          <ul className="mt-1.5 space-y-1">
            {phones.map((p, i) => (
              <li key={p + i} className="text-[15px]">
                <a href={`tel:${p.replace(/[^+0-9]/g, "")}`} className="tabular font-semibold hover:text-brand hover:underline">
                  {p}
                </a>
                {i === 0 && phones.length > 1 && <span className="ml-2 text-xs text-muted">main</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <p className="flex items-center gap-2 text-xs font-medium text-muted">
          <Landmark className="size-3.5" aria-hidden="true" /> Bank accounts
        </p>
        {banks.length === 0 ? (
          <p className="mt-1.5 text-sm text-muted">None on record.</p>
        ) : (
          <ul className="mt-1.5 space-y-2">
            {banks.map((a, i) => (
              <li key={a.account_number + i} className="text-[15px]">
                <span className="tabular font-semibold">{a.account_number}</span> <span className="text-muted">· {a.bank}</span>
                {a.account_name && <span className="block text-xs text-muted">{a.account_name}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
