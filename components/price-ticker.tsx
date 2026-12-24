"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { TrendingDown, TrendingUp, X } from "lucide-react";
import { formatChange, type TickerItem } from "@/lib/market-catalogue";
import { cn } from "@/lib/utils";

const KEY = "price-strip-hidden";
const EVENT = "price-strip-change";

function readHidden() {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/** Whether this device has the strip switched off. Remembered per device, so one person's choice does not affect anyone else. */
export function usePriceStripHidden() {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const sync = () => setHidden(readHidden());
    sync();
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const set = (value: boolean) => {
    try {
      if (value) window.localStorage.setItem(KEY, "1");
      else window.localStorage.removeItem(KEY);
    } catch {
      // Private browsing can refuse storage: the choice then lasts until the page is reloaded.
    }
    setHidden(value);
    window.dispatchEvent(new Event(EVENT));
  };
  return [hidden, set] as const;
}

function Item({ item }: { item: TickerItem }) {
  const up = item.changePct == null || Math.abs(item.changePct) < 0.05 ? null : item.changePct > 0;
  const Arrow = up === false ? TrendingDown : TrendingUp;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap px-4 text-xs">
      <span className="font-semibold">{item.label}</span>
      <span className="tabular">{item.price}</span>
      {item.changePct != null && (
        <span className={cn("tabular inline-flex items-center gap-0.5 font-semibold", up == null ? "text-muted" : up ? "text-ok" : "text-danger")}>
          {up != null && <Arrow className="size-3.5" aria-hidden="true" />}
          {formatChange(item.changePct)}
        </span>
      )}
      <span className="text-muted">{item.note}</span>
    </span>
  );
}

/**
 * Mineral prices moving across the bottom of the app, like a market board.
 * It stops while the pointer is on it, and people who ask their device for
 * less motion get a strip they can swipe instead.
 */
export function PriceTicker({ promise, className }: { promise: Promise<TickerItem[]>; className?: string }) {
  const items = use(promise);
  const [hidden, setHidden] = usePriceStripHidden();
  if (items.length === 0 || hidden) return null;
  // About four seconds a price, so the speed is the same however many there are.
  const seconds = Math.max(30, items.length * 4);
  return (
    <div className={cn("price-strip flex h-8 items-stretch border-t border-line text-ink", className)}>
      <Link href="/prices" aria-label="Mineral prices: open the full page" className="price-strip-track min-w-0 flex-1 overflow-hidden">
        <span className="price-strip-run inline-flex h-full items-center" style={{ animationDuration: `${seconds}s` }}>
          {items.map((item) => (
            <Item key={item.id} item={item} />
          ))}
          {/* A second copy, so the strip loops without a gap. Screen readers get the first only. */}
          <span aria-hidden="true" className="price-strip-copy inline-flex items-center">
            {items.map((item) => (
              <Item key={item.id} item={item} />
            ))}
          </span>
        </span>
      </Link>
      <button
        type="button"
        onClick={() => setHidden(true)}
        aria-label="Hide the price strip on this device"
        title="Hide (switch it back on from the Prices page)"
        className="grid w-8 shrink-0 place-items-center border-l border-line text-muted transition hover:bg-surface-2 hover:text-ink"
      >
        <X className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

/** On the Prices page: brings the strip back for someone who hid it. */
export function ShowStripButton() {
  const [hidden, setHidden] = usePriceStripHidden();
  if (!hidden) return null;
  return (
    <button type="button" onClick={() => setHidden(false)} className="text-sm font-medium text-brand underline-offset-2 hover:underline">
      Show the price strip at the bottom of the app again
    </button>
  );
}
