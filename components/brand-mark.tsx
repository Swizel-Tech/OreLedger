import { appConfig } from "@/config/app";
import { cn } from "@/lib/utils";

/** Placeholder mark: a stylised ore lump. Swap for the ED's logo when it exists. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8", className)}>
      <rect width="32" height="32" rx="8" fill="var(--accent)" />
      <path d="M8 20.5 12.5 10l6 2.5L24 9l-1.5 11.5L15 24z" fill="var(--side)" opacity=".9" />
      <path d="M12.5 10 15 24l3.5-11.5z" fill="#fff" opacity=".25" />
    </svg>
  );
}

export function BrandName({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <BrandMark />
      <span className="leading-tight">
        <span className="block font-semibold tracking-tight">{appConfig.name}</span>
        <span className="block text-xs opacity-70">{appConfig.tagline}</span>
      </span>
    </span>
  );
}
