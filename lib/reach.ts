import { z } from "zod";

/** One bank account for a member of staff or a contact. */
export type BankAccount = { bank: string; account_number: string; account_name: string };

const phone = z.string().trim().regex(/^\+?[0-9][0-9 ()\-]{6,19}$/, "Enter a valid phone number");
const account = z.object({
  bank: z.string().trim().min(2, "Enter the bank").max(80, "Too long"),
  account_number: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ""))
    .refine((v) => /^[0-9]{6,20}$/.test(v), "Account numbers are digits only, usually 10"),
  account_name: z.string().trim().max(120, "Too long"),
});

function readJson(formData: FormData, key: string): unknown[] {
  try {
    const value = JSON.parse(String(formData.get(key) ?? "[]"));
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

/**
 * The extra phone numbers and bank accounts from a form. Empty rows are dropped;
 * a half-filled or invalid row is reported so nothing is saved wrong.
 */
export function parseReach(formData: FormData): { other_phones: string[]; bank_accounts: BankAccount[] } | { error: string; field: "other_phones" | "bank_accounts" } {
  const phones: string[] = [];
  for (const raw of readJson(formData, "other_phones")) {
    const text = String(raw ?? "").trim();
    if (!text) continue;
    const parsed = phone.safeParse(text);
    if (!parsed.success) return { error: `"${text}" is not a valid phone number`, field: "other_phones" };
    if (!phones.includes(parsed.data)) phones.push(parsed.data);
  }
  if (phones.length > 6) return { error: "Six extra phone numbers at most", field: "other_phones" };

  const accounts: BankAccount[] = [];
  for (const raw of readJson(formData, "bank_accounts")) {
    const row = (raw ?? {}) as Partial<BankAccount>;
    if (!String(row.bank ?? "").trim() && !String(row.account_number ?? "").trim() && !String(row.account_name ?? "").trim()) continue;
    const parsed = account.safeParse({ bank: row.bank ?? "", account_number: row.account_number ?? "", account_name: row.account_name ?? "" });
    if (!parsed.success) return { error: `Bank account ${accounts.length + 1}: ${parsed.error.issues[0]?.message ?? "check the details"}`, field: "bank_accounts" };
    accounts.push(parsed.data);
  }
  if (accounts.length > 6) return { error: "Six bank accounts at most", field: "bank_accounts" };
  return { other_phones: phones, bank_accounts: accounts };
}
