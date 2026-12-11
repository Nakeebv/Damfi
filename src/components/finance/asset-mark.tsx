import { cn } from "@/lib/utils";
import { ASSETS, type AssetCode } from "@/lib/assets";

/**
 * Asset identity is typographic: a square, a hairline and the ticker.
 * No invented token logos, no gradient coins.
 */
export function AssetMark({
  asset,
  size = 36,
  className,
  muted = false,
}: {
  asset: AssetCode;
  size?: number;
  className?: string;
  muted?: boolean;
}) {
  const meta = ASSETS[asset];
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center border font-mono font-medium leading-none",
        muted ? "border-[var(--line)] text-ink-faint" : "border-[var(--line)] bg-[var(--surface-2)] text-ink-2",
        className,
      )}
      style={{ width: size, height: size, fontSize: Math.max(8, Math.round(size * 0.27)), letterSpacing: "0.02em" }}
    >
      {meta.code}
    </span>
  );
}

/** Small, quiet label for a rail/network. */
export function RailTag({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center border border-[var(--line)] px-1.5 py-0.5 font-mono text-[0.5rem] uppercase tracking-[0.08em] text-ink-muted",
        className,
      )}
    >
      {children}
    </span>
  );
}
