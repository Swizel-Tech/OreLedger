import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Check, Hourglass, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export const inputClass =
  "mt-1.5 block w-full rounded-xl border border-line bg-surface/80 px-3.5 py-2.5 text-[15px] outline-none transition placeholder:text-muted/60 focus:border-brand focus:ring-4 focus:ring-brand/15 disabled:opacity-60";

const buttonStyles = {
  primary: "gloss bg-gradient-to-b from-highlight to-brand bg-brand text-brand-ink shadow-lg shadow-brand/30 hover:brightness-110 [text-shadow:0_1px_0_rgb(0_0_0/0.18)]",
  secondary: "glass text-ink hover:brightness-105",
  danger: "border border-danger/40 bg-danger/5 text-danger hover:bg-danger/12",
  ok: "gloss bg-gradient-to-b from-leaf-soft via-leaf to-ok text-white shadow-lg shadow-leaf/30 hover:brightness-110 [text-shadow:0_1px_0_rgb(0_0_0/0.18)]",
};

export function buttonClass(variant: keyof typeof buttonStyles = "primary", small = false) {
  return cn(
    "inline-flex items-center justify-center gap-1.5 rounded-xl font-medium transition active:translate-y-px disabled:opacity-60",
    small ? "px-3 py-1.5 text-xs" : "px-4 py-2.5 text-sm",
    buttonStyles[variant],
  );
}

export function Button({
  variant = "primary",
  small,
  className,
  ...props
}: ComponentProps<"button"> & { variant?: keyof typeof buttonStyles; small?: boolean }) {
  return <button {...props} className={cn(buttonClass(variant, small), className)} />;
}

export function LinkButton({
  variant = "primary",
  small,
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: keyof typeof buttonStyles; small?: boolean }) {
  return <Link {...props} className={cn(buttonClass(variant, small), className)} />;
}

export function Field({
  label,
  hint,
  error,
  wide,
  required,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  wide?: boolean;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={cn("block text-sm font-medium", wide && "sm:col-span-2")}>
      {label}
      {required ? (
        <span className="ml-1 text-danger" aria-hidden="true">
          *
        </span>
      ) : null}
      {children}
      {error ? (
        <span role="alert" className="mt-1.5 block text-xs font-normal text-danger">
          {error}
        </span>
      ) : hint ? (
        <span className="mt-1.5 block text-xs font-normal text-muted">{hint}</span>
      ) : null}
    </label>
  );
}

export function Card({
  title,
  description,
  actions,
  children,
  className,
  id,
}: {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  /** So a card elsewhere can link straight to this one. */
  id?: string;
}) {
  return (
    <section id={id} className={cn("glass glass-lit scroll-mt-24 overflow-hidden rounded-2xl", className)}>
      {title && (
        <div className="flex items-center justify-between gap-3 border-b border-line/70 bg-white/30 px-5 py-3.5 dark:bg-white/[0.03]">
          <div>
            <h2 className="font-display text-lg font-semibold">{title}</h2>
            {description && <p className="text-xs text-muted">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

// `chip` is the glossy coloured tile behind an icon; `glow` is the soft pool of the same colour in a card's corner.
export const tones = {
  brand: { text: "text-brand", bg: "bg-brand/10", bar: "bg-gradient-to-r from-brand to-leaf", stroke: "var(--brand)", chip: "from-sky-400 to-blue-600 shadow-blue-500/40", glow: "bg-sky-400/25" },
  sky: { text: "text-brand", bg: "bg-brand/10", bar: "bg-gradient-to-r from-highlight to-leaf", stroke: "var(--highlight)", chip: "from-cyan-300 to-sky-500 shadow-sky-500/40", glow: "bg-cyan-300/30" },
  brass: { text: "text-accent", bg: "bg-accent/15", bar: "bg-accent", stroke: "var(--accent)", chip: "from-amber-300 to-yellow-600 shadow-amber-500/40", glow: "bg-amber-300/30" },
  copper: { text: "text-copper", bg: "bg-copper/12", bar: "bg-copper", stroke: "var(--copper)", chip: "from-orange-300 to-orange-600 shadow-orange-500/40", glow: "bg-orange-300/30" },
  slate: { text: "text-slate", bg: "bg-slate/12", bar: "bg-slate", stroke: "var(--slate)", chip: "from-indigo-300 to-indigo-600 shadow-indigo-500/40", glow: "bg-indigo-300/25" },
  plum: { text: "text-plum", bg: "bg-plum/12", bar: "bg-plum", stroke: "var(--plum)", chip: "from-fuchsia-300 to-purple-600 shadow-purple-500/40", glow: "bg-fuchsia-300/25" },
  ok: { text: "text-ok", bg: "bg-ok/12", bar: "bg-ok", stroke: "var(--ok)", chip: "from-leaf-soft to-ok shadow-leaf/40", glow: "bg-leaf/20" },
  danger: { text: "text-danger", bg: "bg-danger/10", bar: "bg-danger", stroke: "var(--danger)", chip: "from-rose-300 to-rose-600 shadow-rose-500/40", glow: "bg-rose-300/25" },
} as const;

/** A glossy coloured tile holding an icon. */
export function IconChip({ icon: Icon, tone = "brand", className }: { icon: LucideIcon; tone?: Tone; className?: string }) {
  return (
    <span className={cn("gloss grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-lg", tones[tone].chip, className)}>
      <Icon className="relative z-10 size-5" aria-hidden="true" />
    </span>
  );
}
export type Tone = keyof typeof tones;

/** A form section with a coloured icon, a title and a one-line explanation. */
export function FormSection({
  icon: Icon,
  tone = "brand",
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  tone?: Tone;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="glass glass-lit relative rounded-2xl focus-within:z-20">
      <header className="flex items-center gap-3 border-b border-line px-5 py-4">
        <IconChip icon={Icon} tone={tone} />
        <div>
          <h2 className="font-display text-lg font-semibold leading-tight">{title}</h2>
          {description && <p className="text-sm text-muted">{description}</p>}
        </div>
      </header>
      <div className="p-5">{children}</div>
    </section>
  );
}

/** A dashboard figure: coloured icon, big number, unit and a line of context. */
export function StatCard({
  icon: Icon,
  tone = "brand",
  label,
  value,
  unit,
  hint,
  href,
}: {
  icon: LucideIcon;
  tone?: Tone;
  label: string;
  value: string;
  unit?: string;
  hint?: string;
  href?: string;
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-muted">{label}</p>
        <IconChip icon={Icon} tone={tone} className="size-9 [&>svg]:size-[18px]" />
      </div>
      <p className="mt-3 flex items-baseline gap-1.5">
        <span className={cn("font-display tabular font-semibold leading-none", value.length > 9 ? "text-2xl" : "text-4xl", tone === "danger" && "text-danger")}>
          {value}
        </span>
        {unit && <span className="text-sm font-medium text-muted">{unit}</span>}
      </p>
      {hint && <p className={cn("mt-2 text-xs text-muted", href && "pr-6")}>{hint}</p>}
      {href && (
        <span aria-hidden="true" className="absolute bottom-4 right-4 text-muted/70 transition group-hover:translate-x-0.5 group-hover:text-brand">
          <ChevronRight className="size-4" />
        </span>
      )}
      <span aria-hidden="true" className={cn("pointer-events-none absolute -right-10 -top-12 -z-10 size-36 rounded-full blur-2xl", tones[tone].glow)} />
      <span aria-hidden="true" className={cn("absolute inset-x-5 bottom-0 h-1 rounded-t-full opacity-80", tones[tone].bar)} />
    </>
  );
  const cls = "relative overflow-hidden rounded-2xl border border-line bg-surface p-5 pb-6 shadow-card";
  return href ? (
    <Link href={href} className={cn(cls, "group block transition duration-200 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-brand/20")}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** A circular progress ring. `pct` may exceed 100; the arc stops at a full circle. */
export function Ring({
  pct,
  size = 132,
  tone = "brand",
  children,
  label,
}: {
  pct: number;
  size?: number;
  tone?: Tone;
  children?: ReactNode;
  label: string;
}) {
  const stroke = Math.max(8, Math.round(size / 13));
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const shown = Math.min(Math.max(pct, 0), 100);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity={0.14} strokeWidth={stroke} />
        <circle
          className="ring-arc"
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={tones[tone].stroke}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - shown / 100)}
          style={{ "--ring-length": length } as React.CSSProperties}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

/** The stages a lot moves through, with the finished ones ticked. */
export function Journey({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="flex items-start">
      {steps.map((step, i) => {
        const done = i < current;
        const now = i === current;
        return (
          <li key={step} className="relative flex flex-1 flex-col items-center gap-2 text-center" aria-current={now ? "step" : undefined}>
            {i > 0 && (
              <span
                aria-hidden="true"
                className={cn("absolute right-1/2 top-4 h-0.5 w-full -translate-y-1/2", i <= current ? "bg-ok" : "bg-line")}
              />
            )}
            <span
              className={cn(
                "relative z-10 grid size-8 place-items-center rounded-full border-2 text-xs font-semibold",
                done && "border-ok bg-ok text-white",
                now && "border-brand bg-surface text-brand ring-4 ring-brand/15",
                !done && !now && "border-line bg-surface text-muted",
              )}
            >
              {done ? <Check className="size-4" aria-hidden="true" /> : i + 1}
            </span>
            <span className={cn("px-1 text-xs", now ? "font-semibold text-ink" : "text-muted")}>{step}</span>
          </li>
        );
      })}
    </ol>
  );
}

const badgeTones = {
  neutral: "bg-muted/10 text-muted",
  info: "bg-slate/12 text-slate",
  ok: "bg-ok/12 text-ok",
  warn: "bg-sun/20 text-warn",
  danger: "bg-danger/10 text-danger",
  copper: "bg-copper/12 text-copper",
  plum: "bg-plum/12 text-plum",
  brand: "bg-brand/10 text-brand",
};

export function Badge({ tone = "neutral", children }: { tone?: keyof typeof badgeTones; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold", badgeTones[tone])}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-5 py-12 text-center">
      <p className="font-display text-lg font-semibold">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-sm text-sm text-muted">{children}</div>}
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-2xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger">
      {children}
    </p>
  );
}

export const th = "px-5 py-3 text-left text-xs font-semibold text-muted";
export const td = "px-5 py-3.5 text-sm";

/**
 * Shown when a page's data cannot be loaded. If the reason is that its part of
 * the database has not been installed yet, a calm placeholder says so instead
 * of a raw error.
 */
export function LoadProblem({ error, what }: { error: { message: string; code?: string }; what: string }) {
  const notInstalled = error.code === "PGRST205" || error.code === "42P01" || /schema cache|does not exist/i.test(error.message);
  if (!notInstalled) return <ErrorNote>Could not load {what}: {error.message}</ErrorNote>;
  return (
    <div className="rounded-2xl glass border-dashed px-6 py-14 text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand/10 text-brand">
        <Hourglass className="size-7" aria-hidden="true" />
      </span>
      <p className="font-display mt-4 text-2xl font-semibold">Almost ready</p>
      <p className="mx-auto mt-2 max-w-md text-[15px] text-muted">
        This section switches on once its part of the database is installed. Your {what} will show here after that.
      </p>
      <p className="mx-auto mt-4 max-w-md rounded-xl bg-surface-2 px-4 py-3 text-left text-sm text-muted">
        For the administrator: run the latest file in <span className="font-medium text-ink">supabase/migrations/</span> in the Supabase SQL
        editor, then reload this page.
      </p>
    </div>
  );
}
