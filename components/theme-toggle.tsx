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

/** Light / dark switch. Two buttons so the current mode is always visible. */
export function ThemeToggle({ className }: { className?: string }) {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);

  const base =
    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors";
  return (
    <div
      role="group"
      aria-label="Colour mode"
      className={cn("inline-flex rounded-lg border border-line bg-surface p-0.5", className)}
    >
      <button
        type="button"
        onClick={() => setTheme(false)}
        aria-pressed={!dark}
        className={cn(base, !dark ? "bg-brand text-brand-ink" : "text-muted hover:text-ink")}
      >
        <Sun className="size-3.5" aria-hidden="true" /> Light
      </button>
      <button
        type="button"
        onClick={() => setTheme(true)}
        aria-pressed={dark}
        className={cn(base, dark ? "bg-brand text-brand-ink" : "text-muted hover:text-ink")}
      >
        <Moon className="size-3.5" aria-hidden="true" /> Dark
      </button>
    </div>
  );
}
