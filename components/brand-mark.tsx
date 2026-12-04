import { appConfig } from "@/config/app";
import { cn } from "@/lib/utils";

/**
 * Wendish mark: two cut stones side by side that read as a W.
 * Each stone has a lit face and a shaded face, like a separated mineral.
 * Replace with the official logo when the ED supplies one.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" className={cn("size-10 shrink-0", className)}>
      <rect width="40" height="40" rx="11" fill="#0f3a6b" />
      <rect x=".5" y=".5" width="39" height="39" rx="10.5" fill="none" stroke="#5cc8ff" strokeOpacity=".4" />
      <path d="M7 12h6.5v17z" fill="#a8e1ff" />
      <path d="M13.5 12H20l-6.5 17z" fill="#2ea3ec" />
      <path d="M20 12h6.5v17z" fill="#a8e1ff" />
      <path d="M26.5 12H33l-6.5 17z" fill="#2ea3ec" />
      <path d="M7 12h26" stroke="#ffffff" strokeOpacity=".8" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export function BrandName({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-3", className)}>
      <BrandMark />
      <span className="min-w-0 leading-tight">
        <span className="font-display block truncate text-[17px] font-semibold text-white">{appConfig.name}</span>
        <span className="block text-xs text-side-muted">{appConfig.tagline}</span>
      </span>
    </span>
  );
}
