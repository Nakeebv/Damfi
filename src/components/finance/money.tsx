import { cn } from "@/lib/utils";
import { fmtAmount, type AssetCode } from "@/lib/assets";

export function Money({
  value,
  asset,
  sign = false,
  code = false,
  className,
}: {
  value: number | string;
  asset: AssetCode;
  sign?: boolean;
  code?: boolean;
  className?: string;
}) {
  return <span className={cn("num", className)}>{fmtAmount(value, asset, { sign, code })}</span>;
}

/** A status word with a dot. Colour is redundant with the text by design. */
export function StatusWord({ status, className }: { status: string; className?: string }) {
  const s = status.toLowerCase();
  const map: Record<string, { label: string; tone: string }> = {
    completed: { label: "Completed", tone: "text-positive" },
    settled: { label: "Settled", tone: "text-positive" },
    successful: { label: "Completed", tone: "text-positive" },
    pending: { label: "Pending", tone: "text-warning" },
    processing: { label: "Processing", tone: "text-warning" },
    failed: { label: "Failed", tone: "text-negative" },
    reversed: { label: "Reversed", tone: "text-negative" },
    cancelled: { label: "Cancelled", tone: "text-ink-muted" },
    unknown: { label: "Unknown", tone: "text-ink-muted" },
  };
  const v = map[s] ?? { label: status.charAt(0).toUpperCase() + status.slice(1), tone: "text-ink-muted" };
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[0.75rem] font-medium", v.tone, className)}>
      <span className="status-dot" aria-hidden />
      {v.label}
    </span>
  );
}
