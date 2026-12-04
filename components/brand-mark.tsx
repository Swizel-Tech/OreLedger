import { useId } from "react";
import { appConfig } from "@/config/app";
import { cn } from "@/lib/utils";

/**
 * Wendish mark: one unbroken W, drawn as a single stroke of polished metal on
 * a glass tile, with a small gold spark where the ore is caught.
 * Replace with the official logo when the ED supplies one.
 */
export function BrandMark({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={cn("size-11 shrink-0 drop-shadow-[0_6px_14px_rgb(8_60_120/0.45)]", className)}>
      <defs>
        <linearGradient id={`${id}t`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2aa7f0" />
          <stop offset=".55" stopColor="#0a6fc0" />
          <stop offset="1" stopColor="#4a3fc4" />
        </linearGradient>
        <linearGradient id={`${id}w`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#bfe6ff" />
        </linearGradient>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity=".5" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="14" fill={`url(#${id}t)`} />
      {/* gloss across the top half */}
      <path d="M0 14C0 6.3 6.3 0 14 0h20c7.7 0 14 6.3 14 14v6C34 27 14 27 0 20z" fill={`url(#${id}g)`} />
      <rect x=".75" y=".75" width="46.5" height="46.5" rx="13.25" fill="none" stroke="#ffffff" strokeOpacity=".35" strokeWidth="1.5" />
      <path d="M10.5 15.5 17 33l7-14.5L31 33l6.5-17.5" fill="none" stroke={`url(#${id}w)`} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24" cy="12.5" r="2.6" fill="#ffd36b" />
    </svg>
  );
}

/** Mark and name as one lockup: the name sits tight against the mark, the tagline in the mark's blue. */
export function BrandName({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-3", className)}>
      <BrandMark />
      <span className="min-w-0 border-l border-white/15 pl-3 leading-none">
        <span className="font-display block truncate text-[17px] font-semibold tracking-tight text-white">{appConfig.name}</span>
        <span className="mt-1.5 block text-[11px] font-medium text-highlight">{appConfig.tagline}</span>
      </span>
    </span>
  );
}
