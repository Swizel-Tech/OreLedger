"use client";

import Link from "next/link";
import { use, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Bell, CheckCircle2, X } from "lucide-react";
import type { Notifications, Notice } from "@/lib/notifications";
import { cn } from "@/lib/utils";

/**
 * What the person has seen and cleared is remembered on this device.
 * Clearing hides a notice here; it does not change the record behind it,
 * so a problem that is still open can be brought back with "Show cleared".
 */
const SEEN_KEY = "wendish:activity-seen";
const CLEARED_KEY = "wendish:notices-cleared";
const ACTIVITY_CLEARED_KEY = "wendish:activity-cleared";
const listeners = new Set<() => void>();

function read(key: string) {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}
function write(key: string, value: string) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    // Storage unavailable: the change lasts until the page is reloaded.
  }
  listeners.forEach((fn) => fn());
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function useStored(key: string, serverValue = "") {
  return useSyncExternalStore(
    subscribe,
    () => read(key),
    () => serverValue,
  );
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

function Row({ notice, onPick, onClear, time }: { notice: Notice; onPick: () => void; onClear?: () => void; time?: string }) {
  return (
    <li className="group flex items-start">
      <Link href={notice.href} onClick={onPick} className="flex min-w-0 flex-1 gap-3 py-3 pl-4 pr-2 transition hover:bg-surface-2">
        <span aria-hidden="true" className={cn("mt-1.5 size-2 shrink-0 rounded-full", dot[notice.tone])} />
        <span className="min-w-0">
          <span className="block text-sm font-medium">{notice.title}</span>
          {(notice.detail || time) && <span className="block text-xs text-muted">{notice.detail || time}</span>}
        </span>
      </Link>
      {onClear && (
        <button
          type="button"
          onClick={onClear}
          aria-label={`Clear: ${notice.title}`}
          title="Clear"
          className="mr-2 mt-2 grid size-7 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-danger/10 hover:text-danger"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
    </li>
  );
}

export function NotificationBell({ promise }: { promise: Promise<Notifications> }) {
  // Arrives after the page itself; the bell shows empty until then (see the Suspense around it).
  const notifications = use(promise);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const seen = useStored(SEEN_KEY, "9999");
  const clearedRaw = useStored(CLEARED_KEY);
  const activityCleared = useStored(ACTIVITY_CLEARED_KEY);

  const cleared = useMemo(() => new Set(clearedRaw ? clearedRaw.split("|") : []), [clearedRaw]);
  const attention = notifications.attention.filter((n) => !cleared.has(n.id));
  const hiddenCount = notifications.attention.length - attention.length;
  const activity = notifications.activity.filter((n) => !activityCleared || (n.at ?? "") > activityCleared);

  const latest = notifications.activity[0]?.at ?? "";
  const hasNew = activity.length > 0 && latest !== "" && latest > seen;
  const count = attention.length;
  const anything = attention.length > 0 || activity.length > 0;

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
    if (!open && latest) write(SEEN_KEY, latest);
    setOpen((v) => !v);
  }
  function clearOne(id: string) {
    // Only ids that are still live are kept, so the list on the device never grows without end.
    const live = notifications.attention.map((n) => n.id).filter((x) => cleared.has(x));
    write(CLEARED_KEY, [...live, id].join("|"));
  }
  function clearAll() {
    write(CLEARED_KEY, notifications.attention.map((n) => n.id).join("|"));
    write(ACTIVITY_CLEARED_KEY, latest || new Date().toISOString());
  }
  function showCleared() {
    write(CLEARED_KEY, "");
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
        <div className="fixed inset-x-3 top-[4.25rem] z-40 max-h-[75dvh] overflow-y-auto rounded-2xl border border-line bg-surface shadow-2xl shadow-black/25 sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-[23rem]">
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <p className="font-display text-lg font-semibold">Notifications</p>
            {anything && (
              <button type="button" onClick={clearAll} className="rounded-lg px-2 py-1 text-sm font-medium text-brand hover:bg-brand/10">
                Clear all
              </button>
            )}
          </div>

          {!anything ? (
            <div className="px-6 py-10 text-center">
              <CheckCircle2 className="mx-auto size-9 text-ok" aria-hidden="true" />
              <p className="font-display mt-3 text-lg font-semibold">All clear</p>
              <p className="mt-1 text-sm text-muted">New alerts and activity will show here.</p>
            </div>
          ) : (
            <>
              {attention.length > 0 && (
                <>
                  <p className="px-4 pt-3 text-xs font-semibold text-muted">Needs attention</p>
                  <ul>
                    {attention.map((n) => (
                      <Row key={n.id} notice={n} onPick={() => setOpen(false)} onClear={() => clearOne(n.id)} />
                    ))}
                  </ul>
                </>
              )}
              {activity.length > 0 && (
                <>
                  <p className={cn("px-4 pt-3 text-xs font-semibold text-muted", attention.length > 0 && "border-t border-line")}>Latest activity</p>
                  <ul className="pb-1">
                    {activity.map((n) => (
                      <Row key={n.id} notice={n} onPick={() => setOpen(false)} time={n.at ? when(n.at) : undefined} />
                    ))}
                  </ul>
                </>
              )}
            </>
          )}

          {hiddenCount > 0 && (
            <div className="border-t border-line px-4 py-2.5 text-xs text-muted">
              {hiddenCount} cleared {hiddenCount === 1 ? "item is" : "items are"} still open.{" "}
              <button type="button" onClick={showCleared} className="font-medium text-brand hover:underline">
                Show again
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
