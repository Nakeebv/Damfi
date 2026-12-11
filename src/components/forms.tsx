"use client";

import type { ReactNode } from "react";
import { CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export function Summary({
  rows,
  className,
}: {
  rows: { label: string; value: ReactNode; strong?: boolean; hint?: string }[];
  className?: string;
}) {
  return (
    <dl className={cn("divide-y divide-[var(--line)] border-y border-[var(--line)]", className)}>
      {rows.map((r) => (
        <div key={r.label} className="flex items-start justify-between gap-6 py-3.5">
          <dt className="text-[0.75rem] text-ink-muted">
            <span className="block">{r.label}</span>
            {r.hint ? <span className="mt-0.5 block text-[0.6875rem] text-ink-faint">{r.hint}</span> : null}
          </dt>
          <dd className={cn("text-right", r.strong ? "num text-[0.9375rem] font-semibold text-ink" : "num text-[0.8125rem] text-ink-2")}>
            {r.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function SuccessCard({
  title,
  children,
  actions,
  note,
}: {
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
  note?: ReactNode;
}) {
  return (
    <div className="panel p-8 sm:p-12">
      <span className="flex h-12 w-12 items-center justify-center bg-[var(--bank-card-primary)] text-[var(--bank-text-main)]">
        <CheckCircle2 size={22} strokeWidth={1.6} />
      </span>
      <h2 className="mt-6 font-display text-[2rem] font-semibold leading-[1.05] tracking-[-0.03em] text-ink">{title}</h2>
      <div className="mt-3 max-w-md text-[0.875rem] leading-relaxed text-ink-muted">{children}</div>
      {note ? <div className="mt-6 max-w-md">{note}</div> : null}
      {actions ? <div className="mt-8 flex flex-col gap-2 sm:flex-row">{actions}</div> : null}
    </div>
  );
}

export function ReviewRows({ children }: { children: ReactNode }) {
  return <div className="divide-y divide-[var(--line)] border-y border-[var(--line)]">{children}</div>;
}

export function BackButton({ onClick, label = "Back" }: { onClick: () => void; label?: string }) {
  return (
    <Button type="button" variant="ghost" onClick={onClick}>{label}</Button>
  );
}
