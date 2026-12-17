"use client";

import { useTransition, type ReactNode } from "react";
import { askConfirm, type ConfirmOptions } from "@/components/confirm";
import { Button } from "@/components/ui";

/** A button that shows the "Are you sure?" pop-up first, so a slip of the finger doesn't lose a record. */
export function ConfirmRemove({
  action,
  label = "Remove",
  question = "Are you sure you want to remove this?",
  body = "It comes off the totals straight away. A record of it is kept.",
  yes = "Yes, remove",
  children,
  className,
  title,
}: {
  action: (formData: FormData) => Promise<unknown>;
  label?: string;
  question?: string;
  body?: string;
  yes?: string;
  /** A custom button face (e.g. a bin icon) instead of the red button. */
  children?: ReactNode;
  className?: string;
  title?: string;
}) {
  const [pending, start] = useTransition();
  const run = async () => {
    if (!(await askConfirm({ title: question, body, yes, no: "Keep it", tone: "danger" }))) return;
    start(async () => {
      await action(new FormData());
    });
  };
  if (children) {
    return (
      <button type="button" onClick={run} disabled={pending} title={title} className={className}>
        {children}
      </button>
    );
  }
  return (
    <Button type="button" variant="danger" small disabled={pending} onClick={run} className={className} title={title}>
      {pending ? "Removing…" : label}
    </Button>
  );
}

/** Any button that should ask first. Runs `action` only after Yes. */
export function ConfirmButton({
  action,
  confirm,
  children,
  pendingLabel,
  ...button
}: {
  action: () => Promise<unknown>;
  confirm: ConfirmOptions;
  children: ReactNode;
  pendingLabel?: string;
} & Omit<React.ComponentProps<typeof Button>, "onClick" | "type" | "children">) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      {...button}
      disabled={pending || button.disabled}
      onClick={async () => {
        if (!(await askConfirm(confirm))) return;
        start(async () => {
          await action();
        });
      }}
    >
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}
