"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

function isDark() {
  return document.documentElement.classList.contains("dark");
}

function setTheme(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
  try {
    localStorage.setItem("theme", dark ? "dark" : "light");
  } catch {
    // Storage unavailable (private mode): the choice lasts for this visit only.
  }
}

/** Light / dark switch. Both choices stay visible so the current mode is obvious. */
export function ThemeToggle({ className }: { className?: string }) {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);

  const base = "grid size-8 place-items-center rounded-full transition-colors";
  return (
    <div role="group" aria-label="Colour mode" className={cn("inline-flex gap-0.5 rounded-full border border-line bg-surface-2 p-0.5", className)}>
      <button
        type="button"
        onClick={() => setTheme(false)}
        aria-pressed={!dark}
        aria-label="Light mode"
        title="Light mode"
        className={cn(base, !dark ? "bg-surface text-accent shadow-sm" : "text-muted hover:text-ink")}
      >
        <Sun className="size-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => setTheme(true)}
        aria-pressed={dark}
        aria-label="Dark mode"
        title="Dark mode"
        className={cn(base, dark ? "bg-brand text-brand-ink shadow-sm" : "text-muted hover:text-ink")}
      >
        <Moon className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
