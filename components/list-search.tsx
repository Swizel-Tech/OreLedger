"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";

/**
 * A search box for a list page. It hides the rows (anything marked `data-row`)
 * whose text does not contain every word typed. It searches what is loaded on
 * the page: numbers, names, dates, amounts and status all match.
 */
export function ListSearch({ placeholder }: { placeholder: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState("");
  const status = useRef<HTMLParagraphElement>(null);
  const pathname = usePathname();
  const params = useSearchParams().toString();

  useEffect(() => {
    const scope = ref.current?.closest("main") ?? document.body;
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    let visible = 0;
    const rows = scope.querySelectorAll<HTMLElement>("[data-row]");
    rows.forEach((row) => {
      const text = (row.textContent ?? "").toLowerCase();
      const match = words.every((w) => text.includes(w));
      row.hidden = !match;
      // Tables and phone cards show the same record twice; count what is on screen.
      if (match && row.offsetParent !== null) visible++;
    });
    // Written straight to the page: the count is read from the page, not from React state.
    if (status.current) {
      status.current.textContent = !words.length ? "" : visible === 0 ? "Nothing matches. Check the spelling or try fewer words." : `${visible} found`;
    }
  }, [q, pathname, params]);

  return (
    <div ref={ref} className="mb-4 flex flex-wrap items-center gap-3">
      <label className="glass relative flex min-w-0 flex-1 items-center rounded-2xl sm:max-w-md">
        <Search className="pointer-events-none absolute left-3.5 size-4 text-muted" aria-hidden="true" />
        <span className="sr-only">Search this list</span>
        <input
          type="search"
          value={q}
          onChange={(ev) => setQ(ev.target.value)}
          placeholder={placeholder}
          className="w-full rounded-2xl bg-transparent py-2.5 pl-10 pr-10 text-[15px] outline-none placeholder:text-muted focus-visible:ring-4 focus-visible:ring-brand/25 [&::-webkit-search-cancel-button]:hidden"
        />
        {q && (
          <button type="button" onClick={() => setQ("")} aria-label="Clear search" className="absolute right-2 grid size-7 place-items-center rounded-lg text-muted hover:bg-brand/10 hover:text-brand">
            <X className="size-4" />
          </button>
        )}
      </label>
      <p ref={status} role="status" className="text-sm text-muted" />
    </div>
  );
}
