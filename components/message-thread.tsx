"use client";

import { useRef } from "react";
import { Send } from "lucide-react";
import { Button, inputClass } from "@/components/ui";
import { useFormAction } from "@/components/use-form-action";
import type { FormState } from "@/lib/types";
import { cn, formatDateTime } from "@/lib/utils";

export type Message = { id: string; from_platform: boolean; author_name: string | null; body: string; created_at: string; read_at: string | null };

/**
 * One conversation between a company and Mineralserv. `side` is who is looking:
 * their own messages sit on the right, the other side's on the left.
 */
export function MessageThread({ messages, side, otherName }: { messages: Message[]; side: "company" | "platform"; otherName: string }) {
  if (messages.length === 0) return <p className="px-5 py-8 text-center text-sm text-muted">No messages yet.</p>;
  return (
    <ol className="space-y-3 p-5">
      {messages.map((m) => {
        const mine = m.from_platform === (side === "platform");
        return (
          <li key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
            <div className={cn("max-w-[85%] rounded-2xl px-4 py-2.5 text-sm", mine ? "bg-brand text-brand-ink" : "border border-line bg-surface")}>
              <p className="whitespace-pre-wrap break-words">{m.body}</p>
              <p className={cn("mt-1 text-[11px]", mine ? "text-brand-ink/75" : "text-muted")}>
                {mine ? (m.author_name ?? "You") : (m.author_name ?? otherName)} · {formatDateTime(m.created_at)}
                {mine && m.read_at ? " · seen" : ""}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function MessageForm({ action, company, placeholder }: { action: (prev: FormState, formData: FormData) => Promise<FormState>; company?: string; placeholder: string }) {
  const ref = useRef<HTMLFormElement>(null);
  const { state, pending, onSubmit } = useFormAction(action, () => ref.current?.reset());
  return (
    <form ref={ref} onSubmit={onSubmit} className="border-t border-line/70 p-5">
      {company && <input type="hidden" name="company" value={company} />}
      <label className="block text-sm font-medium">
        Your message
        <textarea name="body" required rows={3} maxLength={4000} placeholder={placeholder} className={inputClass} />
      </label>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          <Send className="size-4" aria-hidden="true" /> {pending ? "Sending…" : "Send"}
        </Button>
        {state.ok && !pending && <p className="text-sm text-ok">Sent.</p>}
        {state.error && (
          <p role="alert" className="text-sm text-danger">
            {state.error}
          </p>
        )}
      </div>
    </form>
  );
}
