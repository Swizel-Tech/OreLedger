import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export const inputClass =
  "mt-1.5 block w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:opacity-60";

const buttonStyles = {
  primary: "bg-brand text-brand-ink hover:bg-brand-strong",
  secondary: "border border-line bg-surface text-ink hover:bg-surface-2",
  danger: "border border-danger/40 text-danger hover:bg-danger/10",
  ok: "bg-ok text-white hover:opacity-90",
};

export function buttonClass(variant: keyof typeof buttonStyles = "primary", small = false) {
  return cn(
    "inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition disabled:opacity-60",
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
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={cn("block text-sm font-medium", wide && "sm:col-span-2")}>
      {label}
      {children}
      {error ? (
        <span className="mt-1 block text-xs font-normal text-danger">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-xs font-normal text-muted">{hint}</span>
      ) : null}
    </label>
  );
}

export function Card({ title, actions, children, className }: { title?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-xl border border-line bg-surface", className)}>
      {title && (
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
          <h2 className="text-sm font-semibold">{title}</h2>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

const badgeTones = {
  neutral: "border-line text-muted",
  info: "border-brand/40 text-brand",
  ok: "border-ok/40 text-ok",
  warn: "border-warn/40 text-warn",
  danger: "border-danger/40 text-danger",
};

export function Badge({ tone = "neutral", children }: { tone?: keyof typeof badgeTones; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium", badgeTones[tone])}>
      {children}
    </span>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-5 py-10 text-center">
      <p className="text-sm font-medium">{title}</p>
      {children && <div className="mt-1 text-sm text-muted">{children}</div>}
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 p-4 text-sm text-danger">
      {children}
    </p>
  );
}

export const th = "px-5 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-muted";
export const td = "px-5 py-3 text-sm";
