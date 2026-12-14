"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui";

/** A Remove button that asks "Remove? Yes / Keep" first, so a slip of the finger doesn't lose a record. */
export function ConfirmRemove({ action, label = "Remove", question = "Are you sure?" }: { action: (formData: FormData) => Promise<unknown>; label?: string; question?: string }) {
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();
  if (!asking) {
    return (
      <Button type="button" variant="danger" small onClick={() => setAsking(true)}>
        {label}
      </Button>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-danger">{question}</span>
      <Button
        type="button"
        variant="danger"
        small
        disabled={pending}
        onClick={() =>
          start(async () => {
            await action(new FormData());
            setAsking(false);
          })
        }
      >
        {pending ? "Removing…" : "Yes, remove"}
      </Button>
      <Button type="button" variant="secondary" small disabled={pending} onClick={() => setAsking(false)}>
        Keep
      </Button>
    </span>
  );
}
