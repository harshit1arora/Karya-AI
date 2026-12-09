"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Hand-rolled primitives in the shadcn idiom (no CLI, no runtime dependency).
// Every interactive element is keyboard reachable and labelled.
// ---------------------------------------------------------------------------

type ButtonVariant = "primary" | "secondary" | "ghost" | "outline" | "danger" | "saffron";
type ButtonSize = "xs" | "sm" | "md" | "lg" | "icon";

const buttonBase =
  "relative inline-flex items-center justify-center gap-2 rounded-lg font-medium tracking-[-0.005em] transition-[background-color,box-shadow,transform,color] duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-45 disabled:pointer-events-none select-none active:translate-y-[0.5px]";

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    "bg-primary text-primary-fg hover:bg-primary-hover shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_1px_2px_rgba(11,17,32,0.28)]",
  secondary:
    "bg-surface text-fg border border-line hover:border-line-strong hover:bg-elevated shadow-[0_1px_1px_rgba(11,17,32,0.04)]",
  ghost: "text-muted hover:text-fg hover:bg-primary-soft/70",
  outline: "border border-line-strong/80 text-fg hover:bg-primary-soft/60 hover:border-primary/40",
  danger:
    "bg-critical text-white hover:opacity-92 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_1px_2px_rgba(11,17,32,0.2)]",
  saffron: "bg-saffron text-[#0b1120] hover:opacity-92 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]",
};

const buttonSizes: Record<ButtonSize, string> = {
  xs: "h-6.5 px-2 text-[12px] rounded-md",
  sm: "h-8 px-2.5 text-[13px]",
  md: "h-9 px-3.5 text-[13.5px]",
  lg: "h-10 px-4.5 text-[13.5px]",
  icon: "h-9 w-9",
};

export const Button = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize }
>(function Button({ className, variant = "secondary", size = "md", ...props }, ref) {
  return (
    <button
      ref={ref}
      className={cn(buttonBase, buttonVariants[variant], buttonSizes[size], className)}
      {...props}
    />
  );
});

export function Card({
  className,
  children,
  interactive,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return (
    <div
      className={cn(
        "rounded-xl border border-line bg-surface elev-1",
        interactive && "card-lift cursor-pointer",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  subtitle,
  right,
  icon,
  className,
  dense,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  right?: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
  dense?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-3 border-b border-line",
        dense ? "px-3 py-2" : "px-4 py-3",
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        {icon ? (
          <span className="mt-[1px] grid h-6 w-6 shrink-0 place-items-center rounded-md bg-primary-soft text-primary">
            {icon}
          </span>
        ) : null}
        <div className="min-w-0">
          <div className="text-[13px] font-semibold tracking-[-0.012em] text-fg">{title}</div>
          {subtitle ? (
            <div className="mt-0.5 text-[12.5px] leading-snug text-muted">{subtitle}</div>
          ) : null}
        </div>
      </div>
      {right ? <div className="shrink-0">{right}</div> : null}
    </div>
  );
}

type Tone = "neutral" | "primary" | "success" | "warning" | "critical" | "saffron" | "violet";

const toneStyles: Record<Tone, string> = {
  neutral: "bg-line/60 text-muted border-transparent",
  primary: "bg-primary-soft text-primary border-primary/15",
  success: "bg-success-soft text-success border-success/20",
  warning: "bg-warning-soft text-warning border-warning/25",
  critical: "bg-critical-soft text-critical border-critical/20",
  saffron: "bg-saffron-soft text-[#9a3412] border-saffron/25 dark:text-saffron",
  violet: "bg-primary-soft text-violet border-violet/20",
};

export function Badge({
  children,
  tone = "neutral",
  className,
  dot,
  title,
  mono,
}: {
  children: React.ReactNode;
  tone?: Tone;
  className?: string;
  dot?: boolean;
  title?: string;
  mono?: boolean;
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-1.5 py-[1px] text-[11.5px] font-medium leading-[15px] whitespace-nowrap",
        mono && "font-mono tracking-[-0.02em]",
        toneStyles[tone],
        className,
      )}
    >
      {dot ? (
        <span className="relative flex h-1.5 w-1.5">
          <span className="absolute inset-0 rounded-full bg-current opacity-90" />
        </span>
      ) : null}
      {children}
    </span>
  );
}

export function Progress({
  value,
  className,
  tone = "primary",
  height = 5,
}: {
  value: number;
  className?: string;
  tone?: Tone;
  height?: number;
}) {
  const bar: Record<string, string> = {
    primary: "bg-primary",
    success: "bg-success",
    warning: "bg-warning",
    critical: "bg-critical",
    saffron: "bg-saffron",
    violet: "bg-violet",
    neutral: "bg-muted",
  };
  return (
    <div
      className={cn("w-full overflow-hidden rounded-full bg-line/80", className)}
      style={{ height }}
      role="progressbar"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={cn("h-full rounded-full transition-[width] duration-700 ease-out", bar[tone] ?? bar.primary)}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}

/** Circular progress with an optional centre label. */
export function Ring({
  value,
  size = 64,
  stroke = 6,
  tone = "primary",
  children,
  trackOpacity = 1,
}: {
  value: number;
  size?: number;
  stroke?: number;
  tone?: Tone;
  children?: React.ReactNode;
  trackOpacity?: number;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  const colours: Record<string, string> = {
    primary: "var(--primary)",
    success: "var(--success)",
    warning: "var(--warning)",
    critical: "var(--critical)",
    saffron: "var(--saffron)",
    violet: "var(--violet)",
    neutral: "var(--muted)",
  };
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--line)"
          strokeWidth={stroke}
          opacity={trackOpacity}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={colours[tone] ?? colours.primary}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (pct / 100) * c}
          style={{ transition: "stroke-dashoffset 800ms cubic-bezier(.2,.8,.2,1)" }}
        />
      </svg>
      {children ? (
        <div className="absolute inset-0 grid place-items-center text-center leading-none">{children}</div>
      ) : null}
    </div>
  );
}

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "h-9 w-full rounded-lg border border-line bg-surface px-3 text-[13.5px] text-fg placeholder:text-faint",
        "transition-colors hover:border-line-strong",
        "focus-visible:border-primary/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary/40",
        className,
      )}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "w-full rounded-lg border border-line bg-surface px-3 py-2 text-[13.5px] leading-relaxed text-fg placeholder:text-faint",
        "transition-colors hover:border-line-strong",
        "focus-visible:border-primary/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary/40",
        className,
      )}
      {...props}
    />
  );
}

export function Select({ className, children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "h-9 rounded-lg border border-line bg-surface px-2.5 text-[13px] text-fg",
        "transition-colors hover:border-line-strong",
        "focus-visible:border-primary/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary/40",
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  id,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  id?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      id={id}
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-[21px] w-[36px] shrink-0 rounded-full border transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
        checked ? "border-primary bg-primary" : "border-line-strong bg-line",
      )}
    >
      <span
        className={cn(
          "absolute top-[2px] h-[15px] w-[15px] rounded-full bg-white shadow-sm transition-transform duration-200",
          checked ? "translate-x-[18px]" : "translate-x-[2px]",
        )}
      />
    </button>
  );
}

export function Tabs({
  tabs,
  value,
  onChange,
  className,
  full,
}: {
  tabs: Array<{ id: string; label: string; count?: number }>;
  value: string;
  onChange: (id: string) => void;
  className?: string;
  full?: boolean;
}) {
  return (
    <div
      role="tablist"
      className={cn(
        "inline-flex items-center gap-0.5 rounded-lg border border-line bg-bg p-[3px]",
        full && "flex w-full",
        className,
      )}
    >
      {tabs.map((tb) => {
        const on = value === tb.id;
        return (
          <button
            key={tb.id}
            role="tab"
            aria-selected={on}
            onClick={() => onChange(tb.id)}
            className={cn(
              "flex-1 rounded-md px-2.5 py-1 text-[12.5px] font-medium transition-colors",
              on
                ? "bg-surface text-fg shadow-[0_1px_2px_rgba(11,17,32,0.07)]"
                : "text-muted hover:text-fg",
            )}
          >
            {tb.label}
            {typeof tb.count === "number" ? (
              <span className={cn("ml-1.5 tnum text-[11px]", on ? "text-muted" : "text-faint")}>
                {tb.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/** Compact metric cell used inside a single bordered strip. */
export function Metric({
  label,
  value,
  hint,
  tone = "neutral",
  icon,
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: Tone;
  icon?: React.ReactNode;
  className?: string;
}) {
  const iconTone: Record<Tone, string> = {
    neutral: "bg-line/70 text-muted",
    primary: "bg-primary-soft text-primary",
    success: "bg-success-soft text-success",
    warning: "bg-warning-soft text-warning",
    critical: "bg-critical-soft text-critical",
    saffron: "bg-saffron-soft text-[#9a3412] dark:text-saffron",
    violet: "bg-primary-soft text-violet",
  };
  const valueTone =
    tone === "critical"
      ? "text-critical"
      : tone === "warning"
        ? "text-warning"
        : tone === "success"
          ? "text-success"
          : "text-fg";
  return (
    <div className={cn("flex items-start gap-2.5 px-3.5 py-3", className)}>
      {icon ? (
        <span className={cn("mt-[1px] grid h-7 w-7 shrink-0 place-items-center rounded-lg", iconTone[tone])}>
          {icon}
        </span>
      ) : null}
      <div className="min-w-0">
        <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-faint">{label}</div>
        <div className={cn("mt-1 text-[19px] font-semibold leading-none tracking-[-0.02em] tnum", valueTone)}>
          {value}
        </div>
        {hint ? (
          <div className="mt-1 hidden truncate text-[11.5px] leading-snug text-muted sm:block">{hint}</div>
        ) : null}
      </div>
    </div>
  );
}

/** Kept for compatibility: a single bordered stat card. */
export function Stat({
  label,
  value,
  hint,
  tone = "neutral",
  icon,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: Tone;
  icon?: React.ReactNode;
}) {
  return (
    <Card>
      <Metric label={label} value={value} hint={hint} tone={tone} icon={icon} />
    </Card>
  );
}

/** Horizontal 8-step progress rail. */
export function Stepper({
  steps,
  currentIndex,
  statuses,
  onSelect,
}: {
  steps: Array<{ id: string; label: string }>;
  currentIndex: number;
  statuses: Record<string, string>;
  onSelect?: (id: string) => void;
}) {
  return (
    <div className="flex items-center gap-1">
      {steps.map((s, i) => {
        const status = statuses[s.id] ?? "not-started";
        const done = status === "completed";
        const failed = status === "validation-failed" || status === "evidence-required";
        const escalated = status === "escalated";
        const isCurrent = i === currentIndex;
        return (
          <React.Fragment key={s.id}>
            <button
              onClick={() => onSelect?.(s.id)}
              title={`${s.id} · ${status}`}
              aria-label={`Step ${i + 1}: ${s.label} — ${status}`}
              className={cn(
                "group relative h-7 flex-1 rounded-md border transition-all duration-200",
                done && "border-success/30 bg-success/12",
                failed && "border-warning/40 bg-warning/12",
                escalated && "border-saffron/45 bg-saffron/15",
                !done && !failed && !escalated && "border-line bg-bg",
                isCurrent && "ring-2 ring-primary/35 ring-offset-1 ring-offset-surface",
              )}
            >
              <span
                className={cn(
                  "absolute inset-x-0 top-0 h-[3px] rounded-t-md",
                  done && "bg-success",
                  failed && "bg-warning",
                  escalated && "bg-saffron",
                  !done && !failed && !escalated && "bg-line-strong/50",
                )}
              />
              <span
                className={cn(
                  "absolute inset-0 grid place-items-center text-[10.5px] font-semibold tnum",
                  isCurrent ? "text-primary" : done ? "text-success" : "text-faint",
                )}
              >
                {i + 1}
              </span>
            </button>
          </React.Fragment>
        );
      })}
    </div>
  );
}

export function SectionHeader({
  title,
  subtitle,
  right,
  eyebrow,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  right?: React.ReactNode;
  eyebrow?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {eyebrow ? (
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-primary">{eyebrow}</div>
        ) : null}
        <h1 className="text-[19px] font-semibold leading-tight tracking-[-0.025em] text-fg">{title}</h1>
        {subtitle ? <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-muted">{subtitle}</p> : null}
      </div>
      {right ? <div className="flex shrink-0 flex-wrap items-center gap-1.5">{right}</div> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton rounded-md", className)} />;
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong/80 bg-bg/40 px-6 py-10 text-center">
      {icon ? (
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-surface text-faint elev-1">{icon}</span>
      ) : null}
      <div className="text-[13.5px] font-semibold text-fg">{title}</div>
      {body ? <div className="max-w-sm text-[12.5px] leading-relaxed text-muted">{body}</div> : null}
      {action}
    </div>
  );
}

export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
}) {
  React.useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-[#080c16]/50 backdrop-blur-[3px]"
        onClick={onClose}
        aria-hidden
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          "relative w-full rounded-2xl border border-line bg-surface elev-3",
          wide ? "max-w-3xl" : "max-w-lg",
        )}
      >
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div className="text-[13px] font-semibold tracking-[-0.01em] text-fg">{title}</div>
          <button
            onClick={onClose}
            aria-label="Close dialog"
            className="grid h-7 w-7 place-items-center rounded-md text-muted transition-colors hover:bg-bg hover:text-fg"
          >
            ✕
          </button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto scroll-thin px-4 py-3.5">{children}</div>
        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2 rounded-b-2xl border-t border-line bg-bg/60 px-4 py-3">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function KeyValue({ k, v, mono }: { k: string; v: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-line/60 py-1.5 last:border-0">
      <span className="text-[12px] text-muted">{k}</span>
      <span
        className={cn(
          "text-right text-[12.5px] font-medium text-fg",
          mono && "font-mono text-[12px] tracking-[-0.02em]",
        )}
      >
        {v}
      </span>
    </div>
  );
}

export function Tooltip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span title={label} className="cursor-help">
      {children}
    </span>
  );
}
