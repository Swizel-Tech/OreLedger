"use client";

import { useState } from "react";
import { NotebookPen } from "lucide-react";
import { Button, inputClass } from "@/components/ui";
import { useFormAction } from "@/components/use-form-action";
import { saveSupplierNote } from "./actions";

/** The supplier's notes, editable in place: good quality, short weights, slow delivery and so on. */
export function SupplierNote({ supplierId, notes, canEdit }: { supplierId: string | null; notes: string | null; canEdit: boolean }) {
  const [editing, setEditing] = useState(false);
  const action = supplierId ? saveSupplierNote.bind(null, supplierId) : null;
  const { state, pending, onSubmit } = useFormAction(action ?? (async () => ({})), () => setEditing(false));

  if (!supplierId) return null;
  if (editing && action) {
    return (
      <form onSubmit={onSubmit} className="mt-3">
        <label className="block text-xs font-medium text-muted">
          Notes on this supplier
          <textarea
            name="notes"
            rows={2}
            maxLength={1000}
            defaultValue={notes ?? ""}
            autoFocus
            placeholder="e.g. Good grade, weights always close. Slow to deliver."
            className={inputClass}
          />
        </label>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button type="submit" small disabled={pending}>
            {pending ? "Saving…" : "Save note"}
          </Button>
          <Button type="button" variant="secondary" small onClick={() => setEditing(false)}>
            Cancel
          </Button>
          {state.error && <span className="text-sm text-danger">{state.error}</span>}
        </div>
      </form>
    );
  }
  return (
    <div className="mt-3 flex items-start gap-2 rounded-xl bg-surface px-3 py-2 text-sm">
      <NotebookPen className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
      <p className={notes ? "min-w-0 flex-1 whitespace-pre-line" : "min-w-0 flex-1 text-muted"}>{notes || "No notes yet."}</p>
      {canEdit && (
        <button type="button" onClick={() => setEditing(true)} className="shrink-0 text-sm font-medium text-brand hover:underline">
          {notes ? "Edit" : "Add note"}
        </button>
      )}
    </div>
  );
}
