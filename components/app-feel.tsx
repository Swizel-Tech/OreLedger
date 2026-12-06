"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/**
 * A thin bar across the top from the moment a link is tapped until the new page shows.
 * It answers the tap straight away, which is most of what "fast" feels like on a phone.
 */
export function NavProgress() {
  const pathname = usePathname();
  const params = useSearchParams().toString();
  // The address the person was on when they tapped. Once the address changes, the new page is here.
  const here = `${pathname}?${params}`;
  const [from, setFrom] = useState<string | null>(null);
  const busy = from === here;

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const link = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
      const url = new URL(link.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      // Files (PDFs, the Excel ledger) open outside the app's own pages.
      if (/\/(pdf|receipt|statement|export)$/.test(url.pathname)) return;
      setFrom(`${location.pathname}?${new URLSearchParams(location.search).toString()}`);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  return busy ? <div className="nav-progress" role="progressbar" aria-label="Loading page" /> : null;
}

/**
 * An installed app is left open for hours. When the person comes back to it,
 * fetch fresh figures, so nobody acts on what was on screen this morning.
 */
export function RefreshOnReturn() {
  const router = useRouter();
  const left = useRef(0);
  useEffect(() => {
    const onChange = () => {
      if (document.visibilityState === "hidden") left.current = Date.now();
      else if (left.current && Date.now() - left.current > 60_000) router.refresh();
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, [router]);
  return null;
}
