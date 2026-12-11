import type { LucideIcon } from "lucide-react";
import { CircleSlash, Info, AlertTriangle, CheckCircle2 } from "lucide-react";
import type { ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/** Empty state — composition, not a shrug. Left-aligned by default. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  compact = false,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-start", compact ? "gap-2 py-6" : "gap-3 py-10", className)}>
      {Icon ? (
        <span className="mb-1 flex h-10 w-10 items-center justify-center border border-[var(--line)] bg-[var(--surface)] text-ink-muted">
          <Icon size={17} strokeWidth={1.6} />
        </span>
      ) : null}
      <div className="font-display text-[1.35rem] font-semibold leading-[1.1] tracking-[-0.02em] text-ink">{title}</div>
      {description ? <p className="max-w-[34rem] text-[0.8125rem] leading-relaxed text-ink-muted">{description}</p> : null}
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}

/**
 * Honest unavailable state. Used wherever an operation is unavailable — the
 * interface never pretends the capability exists.
 */
export function UnavailableState({
  title,
  reason,
  requirement,
  className,
  compact = false,
}: {
  title: string;
  reason: string;
  requirement?: ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "border border-[var(--bank-cta-bg)] bg-[var(--bank-cta-bg)] text-[var(--bank-cta-text)]",
        compact ? "p-5" : "p-6 sm:p-8",
        className,
      )}
    >
      <div className="flex items-start gap-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center border border-[rgba(15,31,23,0.25)] text-[var(--bank-cta-text)]">
          <CircleSlash size={17} strokeWidth={1.6} />
        </span>
        <div className="min-w-0">
          <div className="font-mono text-[0.5625rem] uppercase tracking-[0.14em] text-[rgba(15,31,23,0.72)]">Not available</div>
          <h3 className="mt-2 font-display text-[1.6rem] font-semibold leading-[1.1] tracking-[-0.025em] text-[var(--bank-cta-text)]">{title}</h3>
          <p className="mt-2 max-w-[40rem] text-[0.8125rem] leading-relaxed text-[rgba(15,31,23,0.72)]">{reason}</p>
          {requirement ? <div className="mt-4 max-w-[40rem] text-[0.8125rem] leading-relaxed text-[var(--bank-cta-text)]">{requirement}</div> : null}
        </div>
      </div>
    </div>
  );
}

/** Inline note with a semantic left rule. */
export function Note({
  tone = "neutral",
  title,
  children,
  action,
  className,
}: {
  tone?: "neutral" | "brand" | "positive" | "warning" | "negative";
  title?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const config = {
    neutral: { icon: Info, border: "border-l-[var(--line-strong)]", text: "text-ink-2", icon2: "text-ink-muted" },
    brand: { icon: Info, border: "border-l-[var(--bank-card-primary)]", text: "text-ink-2", icon2: "text-[var(--bank-card-primary)]" },
    positive: { icon: CheckCircle2, border: "border-l-positive", text: "text-ink-2", icon2: "text-positive" },
    warning: { icon: AlertTriangle, border: "border-l-warning", text: "text-ink-2", icon2: "text-warning" },
    negative: { icon: AlertTriangle, border: "border-l-negative", text: "text-ink-2", icon2: "text-negative" },
  }[tone];
  const Icon = config.icon;
  return (
    <div className={cn("flex gap-3 border border-[var(--line)] border-l-2 bg-[var(--surface)] py-3 pl-3.5 pr-3.5", config.border, className)}>
      <Icon size={15} className={cn("mt-0.5 shrink-0", config.icon2)} strokeWidth={1.7} />
      <div className="min-w-0 flex-1">
        {title ? <div className="mb-0.5 text-[0.8125rem] font-semibold text-ink">{title}</div> : null}
        <div className={cn("text-[0.8125rem] leading-relaxed", config.text)}>{children}</div>
      </div>
      {action ? <div className="shrink-0 self-center">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  message,
  action,
}: {
  title?: string;
  message?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-2 py-8">
      <div className="font-mono text-[0.5625rem] uppercase tracking-[0.14em] text-negative">Error</div>
      <div className="font-display text-[1.5rem] font-semibold tracking-[-0.02em]">{title}</div>
      {message ? <p className="max-w-[34rem] text-[0.8125rem] text-ink-muted">{message}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function SkeletonRows({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("space-y-3", className)} aria-hidden>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 py-1">
          <div className="skeleton h-9 w-9" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-3 w-1/3" />
            <div className="skeleton h-2.5 w-1/5" />
          </div>
          <div className="skeleton h-4 w-20" />
        </div>
      ))}
    </div>
  );
}

export function DocsLink({ href = "/docs", children = "Read the integration notes" }: { href?: string; children?: ReactNode }) {
  return (
    <Link href={href} className="link-underline text-[0.8125rem] font-medium text-ink-2">
      {children}
    </Link>
  );
}
