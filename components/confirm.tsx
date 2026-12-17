"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { CircleHelp, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";

export type ConfirmOptions = {
  title: string;
  /** What will happen, in a sentence. */
  body?: string;
  /** Lines worth a last look: who, how much. */
  details?: { label: string; value: string }[];
  yes?: string;
  no?: string;
  /** Red for removing or voiding; blue for an ordinary important step. */
  tone?: "danger" | "brand";
};

let open: ((options: ConfirmOptions) => Promise<boolean>) | null = null;

/** Shows the "Are you sure?" pop-up and resolves to true only when Yes is pressed. */
export function askConfirm(options: ConfirmOptions): Promise<boolean> {
  return open ? open(options) : Promise.resolve(true);
}

/** Mounted once in the app. Draws the pop-up over the whole page. */
export function ConfirmHost() {
  const [current, setCurrent] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    open = (options) => new Promise<boolean>((resolve) => setCurrent({ ...options, resolve }));
    return () => {
      open = null;
    };
  }, []);

  useEffect(() => {
    if (!current) return;
    cancel.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        current.resolve(false);
        setCurrent(null);
      }
    };
    document.addEventListener("keydown", onKey);
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = before;
    };
  }, [current]);

  if (!current) return null;
  const answer = (ok: boolean) => {
    current.resolve(ok);
    setCurrent(null);
  };
  const danger = (current.tone ?? "brand") === "danger";

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-end justify-center p-3 sm:items-center sm:p-6">
      <div className="absolute inset-0 bg-[#0b1626]/55 backdrop-blur-sm" onClick={() => answer(false)} aria-hidden="true" />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby={current.body ? "confirm-body" : undefined}
        className="confirm-pop relative w-full max-w-md rounded-3xl border border-line bg-surface p-6 shadow-2xl shadow-[#0b1626]/30"
      >
        <span className={cn("grid size-12 place-items-center rounded-2xl", danger ? "bg-danger/10 text-danger" : "bg-brand/10 text-brand")}>
          {danger ? <TriangleAlert className="size-6" aria-hidden="true" /> : <CircleHelp className="size-6" aria-hidden="true" />}
        </span>
        <h2 id="confirm-title" className="font-display mt-4 text-xl font-semibold leading-snug">
          {current.title}
        </h2>
        {current.body && (
          <p id="confirm-body" className="mt-1.5 text-[15px] text-muted">
            {current.body}
          </p>
        )}
        {current.details && current.details.length > 0 && (
          <dl className="mt-4 divide-y divide-line rounded-2xl border border-line bg-surface-2 px-4 text-sm">
            {current.details.map((d) => (
              <div key={d.label} className="flex items-baseline justify-between gap-4 py-2.5">
                <dt className="text-muted">{d.label}</dt>
                <dd className="min-w-0 break-words text-right font-semibold">{d.value}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Button ref={cancel} type="button" variant="secondary" onClick={() => answer(false)}>
            {current.no ?? "Cancel"}
          </Button>
          <Button type="button" variant={danger ? "danger" : "primary"} onClick={() => answer(true)}>
            {current.yes ?? "Yes, go ahead"}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * For a plain <form action={...}>: put the returned handler on onSubmit and the form
 * only goes through after Yes.
 */
export function useConfirmSubmit(options: ConfirmOptions | ((formData: FormData) => ConfirmOptions | null)) {
  const passed = useRef(false);
  return async (event: FormEvent<HTMLFormElement>) => {
    if (passed.current) {
      passed.current = false;
      return;
    }
    event.preventDefault();
    const form = event.currentTarget;
    const question = typeof options === "function" ? options(new FormData(form)) : options;
    if (!question || (await askConfirm(question))) {
      passed.current = true;
      form.requestSubmit();
    }
  };
}
