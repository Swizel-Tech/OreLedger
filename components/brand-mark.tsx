import { appConfig } from "@/config/app";
import { cn } from "@/lib/utils";

/**
 * The official Wendish Global mark, redrawn from the company letterhead:
 * three green squares and a navy circle. It sits on a white tile so the navy
 * circle stays visible on the dark menu.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" role="img" aria-label="Wendish Global logo" className={cn("size-11 shrink-0 drop-shadow-[0_6px_14px_rgb(8_60_120/0.35)]", className)}>
      <rect width="48" height="48" rx="12" fill="#ffffff" />
      <rect x="9.8" y="8.4" width="14.3" height="14.4" fill="#01be64" />
      <rect x="25" y="8.4" width="14.9" height="14.4" fill="#01be64" />
      <rect x="24.8" y="24.2" width="15.1" height="15" fill="#01be64" />
      <circle cx="16" cy="31.4" r="7.9" fill="#031047" />
    </svg>
  );
}

/** Mark and name as one lockup: the name sits tight against the mark, the tagline in the mark's green. */
export function BrandName({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-3", className)}>
      <BrandMark />
      <span className="min-w-0 border-l border-white/15 pl-3 leading-none">
        <span className="font-display block truncate text-[17px] font-semibold tracking-tight text-white">{appConfig.name}</span>
        <span className="mt-1.5 block text-[11px] font-medium text-leaf-soft">{appConfig.tagline}</span>
      </span>
    </span>
  );
}
