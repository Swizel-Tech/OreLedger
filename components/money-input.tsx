"use client";

import { useRef, useState, type InputHTMLAttributes } from "react";

/** "1250000.5" -> "1,250,000.5". Keeps what is being typed (a trailing dot, trailing zeros). */
export function withCommas(raw: string) {
  if (raw === "") return "";
  const [whole, decimals] = raw.split(".");
  const grouped = (whole || "0").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return decimals === undefined ? grouped : `${grouped}.${decimals}`;
}

/** Strips everything but digits and one decimal point: "1,250,000.50" -> "1250000.50". */
function clean(text: string, decimals: number) {
  let out = text.replace(/[^\d.]/g, "");
  const dot = out.indexOf(".");
  if (dot !== -1) out = out.slice(0, dot + 1) + out.slice(dot + 1).replace(/\./g, "").slice(0, decimals);
  if (decimals === 0) out = out.replace(/\./g, "");
  // No leading zeros ("007" -> "7"), but "0.5" stays.
  return out.replace(/^0+(?=\d)/, "");
}

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "defaultValue" | "onChange" | "type"> & {
  /** Controlled: the plain number as text, e.g. "1250000". */
  value?: string;
  onValueChange?: (raw: string) => void;
  defaultValue?: string | number | null;
  /** Digits allowed after the point. Money is 2. */
  decimals?: number;
};

/**
 * A number field that shows commas as you type (1,250,000) so large amounts are
 * easy to read and hard to get wrong. The form receives the plain number.
 */
export function MoneyInput({ name, value, onValueChange, defaultValue, decimals = 2, className, ...rest }: Props) {
  const [inner, setInner] = useState(() => (defaultValue == null || defaultValue === "" ? "" : clean(String(defaultValue), decimals)));
  const raw = value !== undefined ? value : inner;
  const ref = useRef<HTMLInputElement>(null);

  const onChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const el = event.target;
    // Remember how many digits sit left of the cursor, so it stays put when commas move.
    const before = clean(el.value.slice(0, el.selectionStart ?? el.value.length), decimals).length;
    const next = clean(el.value, decimals);
    if (value === undefined) setInner(next);
    onValueChange?.(next);
    requestAnimationFrame(() => {
      const input = ref.current;
      if (!input || document.activeElement !== input) return;
      let seen = 0;
      let pos = 0;
      const shown = input.value;
      while (pos < shown.length && seen < before) {
        if (shown[pos] !== ",") seen++;
        pos++;
      }
      input.setSelectionRange(pos, pos);
    });
  };

  return (
    <>
      <input ref={ref} {...rest} type="text" inputMode={decimals ? "decimal" : "numeric"} autoComplete="off" value={withCommas(raw)} onChange={onChange} className={className} />
      {name ? <input type="hidden" name={name} value={raw} /> : null}
    </>
  );
}
