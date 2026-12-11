import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Labelled form control. The label is always visible — never a placeholder alone. */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  children,
  className,
}: {
  label: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  error?: string | null;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={htmlFor} className="font-mono text-[0.625rem] font-medium uppercase tracking-[0.1em] text-ink-muted">
          {label}
          {required ? <span className="ml-1 text-negative" aria-hidden>*</span> : null}
        </label>
        {hint ? <span className="text-[0.6875rem] text-ink-faint">{hint}</span> : null}
      </div>
      {children}
      {error ? <p className="text-[0.75rem] font-medium text-negative">{error}</p> : null}
    </div>
  );
}
