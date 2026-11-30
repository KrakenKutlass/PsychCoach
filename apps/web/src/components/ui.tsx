import Link from "next/link";
import clsx from "clsx";
import type { ComponentProps, ReactNode } from "react";
import { AlertTriangle, FlaskConical, Info, Loader2 } from "lucide-react";
import { avatarColors } from "@psycoach/ui";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "accent";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 min-h-11";
const variants: Record<Variant, string> = {
  primary: "bg-navy-900 text-white hover:bg-navy-700",
  accent: "bg-lavender-600 text-white hover:bg-lavender-500",
  secondary: "border border-sand-300 bg-white text-ink-900 hover:bg-sand-100",
  ghost: "text-ink-700 hover:bg-sand-100",
  danger: "bg-rose-700 text-white hover:bg-rose-700/90",
};
const sizes: Record<Size, string> = {
  sm: "px-3 py-1.5 text-sm min-h-9",
  md: "px-4 py-2.5 text-sm",
  lg: "px-6 py-3 text-base",
};

export function Button({
  variant = "primary",
  size = "md",
  loading,
  className,
  children,
  ...props
}: ComponentProps<"button"> & { variant?: Variant; size?: Size; loading?: boolean }) {
  return (
    <button
      className={clsx(base, variants[variant], sizes[size], className)}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading && <Loader2 aria-hidden className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

export function LinkButton({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link className={clsx(base, variants[variant], sizes[size], className)} {...props} />;
}

export function Card({ className, flush, ...props }: ComponentProps<"div"> & { flush?: boolean }) {
  return (
    <div
      className={clsx(
        "rounded-2xl border border-sand-200 bg-white shadow-soft",
        !flush && "p-5 sm:p-6",
        className,
      )}
      {...props}
    />
  );
}

type Tone = "neutral" | "lavender" | "teal" | "blue" | "amber" | "rose" | "navy";
const tones: Record<Tone, string> = {
  neutral: "bg-sand-100 text-ink-700 border-sand-200",
  lavender: "bg-lavender-100 text-lavender-600 border-lavender-100",
  teal: "bg-teal-100 text-teal-700 border-teal-100",
  blue: "bg-blue-100 text-blue-700 border-blue-100",
  amber: "bg-amber-100 text-amber-700 border-amber-100",
  rose: "bg-rose-100 text-rose-700 border-rose-100",
  navy: "bg-navy-900 text-white border-navy-900",
};

export function Badge({
  tone = "neutral",
  className,
  ...props
}: ComponentProps<"span"> & { tone?: Tone }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}

export function Notice({
  tone = "info",
  title,
  children,
  className,
}: {
  tone?: "info" | "warning" | "demo";
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  const Icon = tone === "warning" ? AlertTriangle : tone === "demo" ? FlaskConical : Info;
  const styles = {
    info: "border-blue-100 bg-blue-100/60 text-ink-900",
    warning: "border-amber-100 bg-amber-100 text-ink-900",
    demo: "border-lavender-100 bg-lavender-100/70 text-ink-900",
  }[tone];
  return (
    <div
      role={tone === "warning" ? "alert" : "note"}
      className={clsx("flex gap-3 rounded-xl border p-4 text-sm", styles, className)}
    >
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div className="space-y-1">
        {title && <p className="font-semibold">{title}</p>}
        <div className="text-ink-700">{children}</div>
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  eyebrow?: string;
}) {
  return (
    <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        {eyebrow && <p className="mb-1 text-sm font-medium text-lavender-600">{eyebrow}</p>}
        <h1 className="font-serif text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        {description && <p className="mt-2 text-ink-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function EmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-sand-300 bg-white/60 px-6 py-10 text-center">
      {icon && <div className="mb-3 text-lavender-500">{icon}</div>}
      <h3 className="font-semibold">{title}</h3>
      {children && <p className="mt-1 max-w-md text-sm text-ink-500">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2 text-sm text-ink-500">
      <Loader2 aria-hidden className="size-4 animate-spin" />
      {label}
    </span>
  );
}

/** Abstract initials avatar for fictional clients. Never a photo of a real person. */
export function ClientAvatar({
  initials,
  hue,
  size = "md",
  label,
}: {
  initials: string;
  hue: number;
  size?: "sm" | "md" | "lg";
  label?: string;
}) {
  const c = avatarColors(hue);
  const dims = { sm: "size-9 text-sm", md: "size-12 text-base", lg: "size-16 text-xl" }[size];
  return (
    <span
      role="img"
      aria-label={label ?? `Abstract avatar for fictional client ${initials}`}
      className={clsx(
        "inline-flex shrink-0 items-center justify-center rounded-2xl font-serif font-semibold",
        dims,
      )}
      style={{ background: c.bg, color: c.fg }}
    >
      {initials}
    </span>
  );
}

export function Field({
  label,
  hint,
  error,
  id,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  id: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-ink-900">
        {label}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-xs text-ink-500">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-xs font-medium text-rose-700">
          {error}
        </p>
      )}
    </div>
  );
}

export const inputClass =
  "block w-full rounded-xl border border-sand-300 bg-white px-3.5 py-2.5 text-base text-ink-900 placeholder:text-ink-500/70 focus:border-lavender-500 focus:outline-none focus:ring-2 focus:ring-lavender-100 min-h-11";
