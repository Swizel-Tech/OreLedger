"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Bell, CheckCircle2 } from "lucide-react";
import type { Notifications, Notice } from "@/lib/notifications";
import { cn } from "@/lib/utils";

const SEEN_KEY = "wendish:activity-seen";
const listeners = new Set<() => void>();

function readSeen() {
  try {
    return localStorage.getItem(SEEN_KEY) ?? "";
  } catch {
    return "";
  }
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function markSeen(at: string) {
  try {
    localStorage.setItem(SEEN_KEY, at);
  } catch {
    // Storage unavailable: the "new" dot simply stays until the next visit.
  }
  listeners.forEach((fn) => fn());
}

const dot = { danger: "bg-danger", warn: "bg-accent", info: "bg-brand", ok: "bg-ok" } as const;

function when(at: string) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(at).getTime()) / 60000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  const days = Math.round(hours / 24);
  return `${days} ${days === 1 ? "day" : "days"} ago`;
}

function Row({ notice, onPick, time }: { notice: Notice; onPick: () => void; time?: string }) {
  return (
    <li>
      <Link href={notice.href} onClick={onPick} className="flex gap-3 px-4 py-3 transition hover:bg-surface-2">
        <span aria-hidden="true" className={cn("mt-1.5 size-2 shrink-0 rounded-full", dot[notice.tone])} />
        <span className="min-w-0">
          <span className="block text-sm font-medium">{notice.title}</span>
          {(notice.detail || time) && <span className="block text-xs text-muted">{notice.detail || time}</span>}
        </span>
      </Link>
    </li>
  );
}

export function NotificationBell({ notifications }: { notifications: Notifications }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const seen = useSyncExternalStore(subscribe, readSeen, () => "9999");

  const { attention, activity } = notifications;
  const latest = activity[0]?.at ?? "";
  const hasNew = latest !== "" && latest > seen;
  const count = attention.length;

  useEffect(() => {
    if (!open) return;
    function onDown(event: MouseEvent) {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function toggle() {
    if (!open && latest) markSeen(latest);
    setOpen((v) => !v);
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={count ? `Notifications: ${count} need attention` : "Notifications"}
        className="relative grid size-9 place-items-center rounded-full border border-line bg-surface text-ink transition hover:border-brand/50"
      >
        <Bell className="size-[18px]" aria-hidden="true" />
        {count > 0 ? (
          <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-danger px-1 text-[11px] font-semibold leading-5 text-white">
            {count > 9 ? "9+" : count}
          </span>
        ) : hasNew ? (
          <span className="absolute right-0 top-0 size-2.5 rounded-full border-2 border-surface bg-brand" />
        ) : null}
      </button>

      {open && (
        <div className="fixed inset-x-3 top-[4.25rem] z-40 max-h-[75dvh] overflow-y-auto rounded-2xl border border-line bg-surface shadow-card sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-[22rem]">
          <div className="border-b border-line px-4 py-3">
            <p className="font-display text-lg font-semibold">Notifications</p>
          </div>

          <p className="px-4 pt-3 text-xs font-semibold text-muted">Needs attention</p>
          {attention.length === 0 ? (
            <p className="flex items-center gap-2 px-4 py-3 text-sm text-muted">
              <CheckCircle2 className="size-4 text-ok" aria-hidden="true" /> Nothing is waiting on you.
            </p>
          ) : (
            <ul>
              {attention.map((n) => (
                <Row key={n.id} notice={n} onPick={() => setOpen(false)} />
              ))}
            </ul>
          )}

          <p className="border-t border-line px-4 pt-3 text-xs font-semibold text-muted">Latest activity</p>
          {activity.length === 0 ? (
            <p className="px-4 py-3 text-sm text-muted">Activity shows here as lots are weighed in and moved along.</p>
          ) : (
            <ul className="pb-1">
              {activity.map((n) => (
                <Row key={n.id} notice={n} onPick={() => setOpen(false)} time={n.at ? when(n.at) : undefined} />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
