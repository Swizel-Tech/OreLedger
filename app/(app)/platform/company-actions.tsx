"use client";

import { useState } from "react";
import { Button, inputClass } from "@/components/ui";
import { useFormAction } from "@/components/use-form-action";
import { setCompanyStatus } from "./actions";

type Status = "pending" | "active" | "suspended" | "rejected";

/** The buttons under one company: what can be done depends on where it stands. */
export function CompanyActions({ id, name, status, own }: { id: string; name: string; status: Status; own: boolean }) {
  // Which "needs a reason" step is open, if any.
  const [asking, setAsking] = useState<"suspended" | "rejected" | null>(null);
  const { state, pending, onSubmit } = useFormAction(
    setCompanyStatus,
    () => setAsking(null),
    (formData) => {
      const to = formData.get("status");
      if (to === "active") return { title: status === "pending" ? `Approve ${name}?` : `Switch ${name} back on?`, body: "Their people can sign in and use their shed straight away.", yes: status === "pending" ? "Yes, approve" : "Yes, switch on", tone: "brand" as const };
      if (to === "rejected") return { title: `Reject ${name}?`, body: "They will see your reason when they sign in.", yes: "Yes, reject", tone: "danger" as const };
      return { title: `Switch off ${name}?`, body: "Nobody there can open their records until you switch them back on. Nothing is deleted.", yes: "Yes, switch off", tone: "danger" as const };
    },
  );

  if (own) return <p className="text-xs text-muted">Your own company. It cannot be switched off from here.</p>;

  return (
    <div className="space-y-2">
      {asking ? (
        <form onSubmit={onSubmit} className="space-y-2">
          <input type="hidden" name="company" value={id} />
          <input type="hidden" name="status" value={asking} />
          <label className="block text-sm font-medium">
            Reason (the company will see this)
            <input name="reason" required minLength={3} maxLength={300} autoFocus className={inputClass} />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="danger" small disabled={pending}>
              {pending ? "Saving…" : asking === "rejected" ? "Reject" : "Switch off"}
            </Button>
            <Button type="button" variant="secondary" small onClick={() => setAsking(null)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          {status !== "active" && (
            <form onSubmit={onSubmit}>
              <input type="hidden" name="company" value={id} />
              <input type="hidden" name="status" value="active" />
              <Button type="submit" variant="ok" small disabled={pending}>
                {status === "pending" ? "Approve" : "Switch back on"}
              </Button>
            </form>
          )}
          {status === "pending" && (
            <Button type="button" variant="danger" small onClick={() => setAsking("rejected")}>
              Reject
            </Button>
          )}
          {status === "active" && (
            <Button type="button" variant="danger" small onClick={() => setAsking("suspended")}>
              Switch off
            </Button>
          )}
        </div>
      )}
      {state.error && (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      )}
    </div>
  );
}
