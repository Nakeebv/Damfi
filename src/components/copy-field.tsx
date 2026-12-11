"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export function CopyField({
  label,
  value,
  mono = true,
  hint,
  className,
}: {
  label: string;
  value?: string | null;
  mono?: boolean;
  hint?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  if (!value) return null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(value!.replace(/\s+/g, ""));
      setCopied(true);
      toast.success(`${label} copied`);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Your browser blocked clipboard access. Select the value and copy it manually.");
    }
  }

  return (
    <div className={cn("flex items-start justify-between gap-6 py-3.5", className)}>
      <div className="min-w-0">
        <div className="font-mono text-[0.5625rem] uppercase tracking-[0.12em] text-ink-muted">{label}</div>
        <div className={cn("mt-1.5 break-all text-[0.9375rem] font-medium text-ink", mono && "mono")}>{value}</div>
        {hint ? <div className="mt-1 text-[0.75rem] text-ink-muted">{hint}</div> : null}
      </div>
      <button
        type="button"
        onClick={copy}
        aria-label={`Copy ${label}`}
        className="focus-ring mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center border border-[var(--line)] text-ink-muted transition-colors hover:border-[var(--line-strong)] hover:text-ink"
      >
        {copied ? <Check size={14} className="text-positive" /> : <Copy size={14} />}
      </button>
      <span className="sr-only" aria-live="polite">
        {copied ? `${label} copied to clipboard` : ""}
      </span>
    </div>
  );
}
