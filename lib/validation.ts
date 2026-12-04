import { z } from "zod";

/**
 * Shared field rules. The `pattern` strings go on the HTML inputs so the
 * browser checks as the user types; the zod rules repeat the same check on
 * the server, which is the one that counts.
 */

// A name must contain at least two letters, so "12345" is not a name.
const twoLetters = /\p{L}[^\p{L}]*\p{L}/u;

export const patterns = {
  /** Company or person: letters required, digits and common punctuation allowed. */
  name: "(?=.*\\p{L}.*\\p{L})[\\p{L}\\p{N} .,'&\\(\\)\\/\\-]{2,160}",
  /** A person's name: letters, spaces, dots, apostrophes and hyphens only. */
  person: "[\\p{L} .'\\-]{2,120}",
  phone: "\\+?[0-9][0-9 \\(\\)\\-]{6,19}",
  plate: "[A-Za-z0-9][A-Za-z0-9 \\-]{2,11}",
} as const;

export const hints = {
  name: "Use the real name. It needs letters, not just numbers.",
  person: "Letters only, e.g. Musa Ibrahim.",
  phone: "Digits only, e.g. 0803 123 4567 or +234 803 123 4567.",
  plate: "Letters and numbers, e.g. ABJ-123-XY.",
} as const;

const blankToNull = (v: string) => (v === "" ? null : v);

/**
 * Optional fields: a field that is missing from the form counts as blank.
 * Without this, a form that simply has no "notes" box fails with no message.
 */
const lenient = <T extends z.ZodType>(schema: T) => z.preprocess((v) => (v == null ? "" : v), schema);

export const nameRule = (label = "Name") =>
  z
    .string()
    .trim()
    .min(2, `${label} is required`)
    .max(160, `${label} is too long`)
    .regex(/^[\p{L}\p{N} .,'&()/\-]+$/u, `${label} has characters that are not allowed`)
    .regex(twoLetters, `${label} needs letters, not just numbers`);

const optionalPersonRule = z
  .string()
  .trim()
  .max(120)
  .refine((v) => v === "" || /^[\p{L} .'\-]{2,}$/u.test(v), "Use letters only for a person's name")
  .transform(blankToNull);

const optionalPhoneRule = z
  .string()
  .trim()
  .refine((v) => v === "" || /^\+?[0-9][0-9 ()\-]{6,19}$/.test(v), "Enter a valid phone number")
  .transform(blankToNull);

const optionalPlateRule = z
  .string()
  .trim()
  .refine((v) => v === "" || /^[A-Za-z0-9][A-Za-z0-9 \-]{2,11}$/.test(v), "Enter a valid plate number")
  .transform((v) => (v === "" ? null : v.toUpperCase()));

const optionalEmailRule = z
  .string()
  .trim()
  .max(200)
  .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email")
  .transform((v) => (v === "" ? null : v.toLowerCase()));

export const optionalText = (max = 300) => lenient(z.string().trim().max(max, "Too long").transform(blankToNull));

export const optionalNumber = (min: number, max: number, message: string) =>
  lenient(
    z
      .string()
      .trim()
      .transform((v) => (v === "" ? null : Number(v)))
      .refine((v) => v === null || (Number.isFinite(v) && v >= min && v <= max), message),
  );
export const optionalPerson = lenient(optionalPersonRule);
export const optionalPhone = lenient(optionalPhoneRule);
export const optionalPlate = lenient(optionalPlateRule);
export const optionalEmail = lenient(optionalEmailRule);
