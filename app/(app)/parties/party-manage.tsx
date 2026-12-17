"use client";

import { useState, useTransition } from "react";
import { EyeOff, RotateCcw, Trash2 } from "lucide-react";
import { askConfirm } from "@/components/confirm";
import { Button } from "@/components/ui";
import { deleteParty, setPartyActive } from "./actions";

export function PartyManage({
  id,
  name,
  active,
  uses,
  canDelete,
}: {
  id: string;
  name: string;
  active: boolean;
  uses: string[];
  canDelete: boolean;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(fn: () => Promise<{ error?: string } | undefined>) {
    setError(null);
    start(async () => {
      const result = await fn();
      if (result?.error) setError(result.error);
    });
  }

  return (
    <div className="max-w-3xl space-y-4">
      {!active && (
        <p className="rounded-2xl border border-warn/30 bg-warn/8 px-4 py-3 text-sm">
          <span className="font-semibold">{name} is deactivated.</span> They don&apos;t show when you pick a contact on forms. Their records are kept.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="font-semibold">{active ? "Deactivate" : "Reactivate"}</p>
          <p className="mt-1 text-sm text-muted">
            {active
              ? "Hide them from the pick-lists on forms. Everything already recorded stays as it is."
              : "Show them in the pick-lists on forms again."}
          </p>
          <Button
            type="button"
            variant="secondary"
            small
            className="mt-3"
            disabled={pending}
            onClick={async () => {
              if (
                await askConfirm(
                  active
                    ? { title: `Deactivate ${name}?`, body: "They stop showing in the pick-lists on forms. Their records are kept, and you can reactivate them any time.", yes: "Yes, deactivate" }
                    : { title: `Reactivate ${name}?`, body: "They show in the pick-lists on forms again.", yes: "Yes, reactivate" },
                )
              )
                run(() => setPartyActive(id, !active));
            }}
          >
            {active ? <EyeOff className="size-4" aria-hidden="true" /> : <RotateCcw className="size-4" aria-hidden="true" />}
            {active ? "Deactivate" : "Reactivate"}
          </Button>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="font-semibold">Delete</p>
          {uses.length > 0 ? (
            <p className="mt-1 text-sm text-muted">
              Can&apos;t be deleted: {uses.join(", ")} on record. Deactivate instead.
            </p>
          ) : !canDelete ? (
            <p className="mt-1 text-sm text-muted">Only Mr Joshua or an admin can delete contacts. You can deactivate them.</p>
          ) : (
            <>
              <p className="mt-1 text-sm text-muted">Nothing is recorded against them, so they can be removed completely. Useful for a mistake or a duplicate.</p>
              <Button
                type="button"
                variant="danger"
                small
                className="mt-3"
                disabled={pending}
                onClick={async () => {
                  if (await askConfirm({ title: `Delete ${name} for good?`, body: "This can't be undone. To only hide them from forms, deactivate instead.", yes: "Yes, delete", no: "Keep", tone: "danger" })) run(() => deleteParty(id));
                }}
              >
                <Trash2 className="size-4" aria-hidden="true" /> Delete contact
              </Button>
            </>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
