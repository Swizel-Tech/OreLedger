import { wordmarkBox, wordmarkPath } from "@/components/brand-wordmark";
import { appConfig } from "@/config/app";
import { initials } from "@/lib/branding";
import { cn } from "@/lib/utils";

/** The two colours of the Mineralserv logo. */
export const brandColours = { green: "#10302b", gold: "#ebb721" } as const;

/**
 * The Mineralserv mark on its own: a shed roof, two rows of stacked bars with
 * one gold block, and the roof mirrored below. `ink` colours everything but the gold block.
 */
export function BrandGlyph({ ink = brandColours.green, x = 0, y = 0, scale = 1 }: { ink?: string; x?: number; y?: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M63 0 116.5 31h-107z" fill={ink} />
      <rect y="43" width="79" height="24.5" fill={ink} />
      <rect x="90" y="43" width="36.5" height="24.5" fill={brandColours.gold} />
      <rect y="79" width="79" height="24.5" fill={ink} />
      <rect x="90" y="79" width="36.5" height="24.5" fill={ink} />
      <path d="M9.5 114.5h107L63 145.5z" fill={ink} />
    </g>
  );
}

/** The mark on a white tile, so it reads on the dark menu as well as on light pages. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" role="img" aria-label={`${appConfig.name} logo`} className={cn("size-11 shrink-0 drop-shadow-[0_6px_14px_rgb(8_60_120/0.35)]", className)}>
      <rect width="48" height="48" rx="12" fill="#ffffff" />
      <BrandGlyph x={11.35} y={9.45} scale={0.2} />
    </svg>
  );
}

/** The name in the logo's own lettering. Takes the text colour, so it can be white on dark and ink on light. */
export function BrandWordmark({ className }: { className?: string }) {
  return (
    <svg viewBox={wordmarkBox} role="img" aria-label={appConfig.name} className={cn("h-4 w-auto", className)}>
      <path d={wordmarkPath} fill="currentColor" fillRule="evenodd" />
    </svg>
  );
}

/** A company's own logo on the white tile, or its initials until it uploads one. */
export function CompanyMark({ name, logo, className }: { name: string | null; logo: string | null; className?: string }) {
  return (
    <span className={cn("grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-white shadow-[0_6px_14px_rgb(8_60_120/0.35)]", className)}>
      {logo ? (
        // A small picture kept with the company's settings, so there is no separate file to load.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo} alt={name ? `${name} logo` : "Company logo"} className="size-full object-contain p-1" />
      ) : (
        <span aria-hidden="true" className="font-display text-[0.95em] font-semibold text-brand">
          {initials(name)}
        </span>
      )}
    </span>
  );
}

/**
 * The lockup at the top of the menu. A company sees its own logo and name, with
 * the product credited in small print; before a company is known, the product's own.
 */
export function BrandName({ company, logo = null, className }: { company?: string | null; logo?: string | null; className?: string }) {
  if (!company) {
    return (
      <span className={cn("flex items-center gap-3", className)}>
        <BrandMark />
        <span className="side-label min-w-0 border-l border-white/15 pl-3 leading-none">
          <BrandWordmark className="h-[15px] text-white" />
          <span className="mt-2 block truncate text-[11px] font-medium text-leaf-soft">{appConfig.tagline}</span>
        </span>
      </span>
    );
  }
  return (
    <span className={cn("flex items-center gap-3", className)}>
      <CompanyMark name={company} logo={logo} />
      <span className="side-label min-w-0 leading-none">
        <span className="font-display line-clamp-2 text-[15px] font-semibold leading-tight tracking-tight text-white">{company}</span>
        <span className="mt-1.5 flex items-center gap-1 text-[10px] font-medium text-side-muted">
          Powered by <BrandWordmark className="h-[9px] text-side-ink" />
        </span>
      </span>
    </span>
  );
}
