"use client";

import { useEffect, useRef, useState, type InputHTMLAttributes } from "react";

/** "2026-12-07" -> "Monday, 7 December 2026" */
function inWords(iso: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/**
 * A date box that spells the chosen date out underneath, so 07/12 can't quietly
 * become 12 July when the computer shows dates month-first.
 */
export function DateInput({ value, defaultValue, onChange, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const ref = useRef<HTMLInputElement>(null);
  const [inner, setInner] = useState(String(defaultValue ?? ""));
  const shown = value !== undefined ? String(value ?? "") : inner;

  // A form reset puts the default back; keep the words in step.
  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const onReset = () => setTimeout(() => setInner(ref.current?.value ?? ""), 0);
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);

  const words = inWords(shown);
  return (
    <>
      <input
        ref={ref}
        type="date"
        {...rest}
        {...(value !== undefined ? { value } : { defaultValue })}
        onChange={(event) => {
          if (value === undefined) setInner(event.target.value);
          onChange?.(event);
        }}
      />
      {words && <span className="mt-1 block text-xs font-medium text-brand">{words}</span>}
    </>
  );
}
