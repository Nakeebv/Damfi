import * as React from "react";
import { cn } from "cn";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-11 w-full min-w-0 rounded-[var(--r-sm)] border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-2 text-[0.875rem] text-ink",
        "transition-[border-color,box-shadow] duration-150 outline-none",
        "placeholder:text-ink-faint",
        "focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20",
        "disabled:cursor-not-allowed disabled:opacity-50",
        "aria-invalid:border-negative aria-invalid:ring-2 aria-invalid:ring-negative/15",
        "file:mr-3 file:h-7 file:rounded-[var(--r-xs)] file:border-0 file:bg-[var(--surface-2)] file:px-3 file:text-[0.6875rem] file:font-semibold file:text-ink-2",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
