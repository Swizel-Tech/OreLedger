"use client";

import { useEffect, useState } from "react";
import { Share, SquarePlus, X } from "lucide-react";

/** Chrome and Android fire this when the app can be installed; it is not in the standard types yet. */
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const DISMISSED = "wendish:install-dismissed";
const TWO_WEEKS = 14 * 24 * 60 * 60 * 1000;

/** Starts the service worker: installable app, offline page, and push notifications later. */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (location.protocol !== "https:" && location.hostname !== "localhost") return;
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }, []);
  return null;
}

/**
 * A small card, on phones only, offering to put the app on the home screen.
 * Android can install with one tap. An iPhone has no install button, so the card
 * shows the two taps to make in Safari. "Not now" hides it for two weeks.
 */
export function InstallPrompt() {
  const [mode, setMode] = useState<"hidden" | "android" | "ios">("hidden");
  const [event, setEvent] = useState<InstallEvent | null>(null);

  useEffect(() => {
    const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const phone = matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 900;
    let recently = false;
    try {
      recently = Date.now() - Number(localStorage.getItem(DISMISSED) ?? 0) < TWO_WEEKS;
    } catch {}
    if (standalone || !phone || recently) return;

    const onPrompt = (e: Event) => {
      e.preventDefault(); // keep Chrome's own banner away; ours is quieter
      setEvent(e as InstallEvent);
      setMode("android");
    };
    const onInstalled = () => setMode("hidden");
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    // iPhone and iPad: only Safari can add to the home screen, and it never announces it.
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
    const safari = ios && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
    const timer = safari ? window.setTimeout(() => setMode("ios"), 2500) : undefined;

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      window.clearTimeout(timer);
    };
  }, []);

  if (mode === "hidden") return null;

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISSED, String(Date.now()));
    } catch {}
    setMode("hidden");
  };
  const install = async () => {
    if (!event) return;
    await event.prompt();
    await event.userChoice.catch(() => undefined);
    setEvent(null);
    setMode("hidden");
  };

  return (
    <aside aria-label="Install the app" className="install-card fixed inset-x-3 border border-line bg-surface z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl p-3 shadow-2xl">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="" width={44} height={44} className="size-11 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1 text-sm leading-snug">
        <p className="font-semibold">Put Wendish on your phone</p>
        {mode === "android" ? (
          <p className="text-xs text-muted">Opens full screen from your home screen, like any app.</p>
        ) : (
          <p className="text-xs text-muted">
            Tap <Share className="inline size-3.5 align-[-2px]" aria-label="Share" /> at the bottom of Safari, then{" "}
            <span className="whitespace-nowrap font-medium text-ink">
              Add to Home Screen <SquarePlus className="inline size-3.5 align-[-2px]" aria-hidden="true" />
            </span>
            .
          </p>
        )}
      </div>
      {mode === "android" && (
        <button type="button" onClick={install} className="gloss shrink-0 rounded-xl bg-gradient-to-b from-highlight to-brand px-3.5 py-2 text-sm font-semibold text-brand-ink shadow-md shadow-brand/30">
          Install
        </button>
      )}
      <button type="button" onClick={dismiss} aria-label="Not now" className="grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-muted/10">
        <X className="size-4" />
      </button>
    </aside>
  );
}
