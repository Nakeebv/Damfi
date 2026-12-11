import { cn } from "@/lib/utils";
import { BRAND } from "@/lib/brand";

type MarkProps = {
  size?: number;
  tone?: "default" | "inverse" | "mono" | "bone";
  className?: string;
  title?: string;
};

/**
 * DamFi symbol — "the D/F ligature".
 *
 * One continuous D bowl and stem, with the F's top and middle arms extending
 * from the shared stem. The prestige crossbar is the F's middle arm: the only
 * colour in the mark. Drawn on a 48 unit grid; weights survive a 16px favicon.
 */
export function BrandMark({ size = 32, tone = "default", className, title }: MarkProps) {
  const glyph = tone === "inverse" ? "var(--canvas)" : tone === "bone" ? "var(--bank-text-main)" : "var(--ink)";
  const accent = tone === "mono" ? glyph : tone === "bone" ? "var(--bank-cta-bg)" : "var(--brand)";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={cn("shrink-0", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {title ? <title>{title}</title> : null}
      <path d="M7 8h10" stroke={glyph} strokeWidth="5.2" strokeLinecap="round" />
      <path d="M9 21h8" stroke={accent} strokeWidth="5.2" strokeLinecap="round" />
      <path
        d="M17 8h5c12 0 20 7.2 20 16s-8 16-20 16h-5"
        stroke={glyph}
        strokeWidth="6.4"
        strokeLinecap="round"
      />
      <path d="M17 8v32" stroke={glyph} strokeWidth="6.4" strokeLinecap="round" />
    </svg>
  );
}

/** App icon: the ligature reversed out of an ink tile. */
export function BrandTile({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={className} aria-hidden>
      <rect width="48" height="48" rx="10.5" fill="var(--ink)" />
      <g transform="translate(2 3) scale(0.86)">
        <path d="M7 8h10" stroke="var(--canvas)" strokeWidth="5.2" strokeLinecap="round" />
        <path d="M9 21h8" stroke="var(--brand)" strokeWidth="5.2" strokeLinecap="round" />
        <path d="M17 8h5c12 0 20 7.2 20 16s-8 16-20 16h-5" stroke="var(--canvas)" strokeWidth="6.4" strokeLinecap="round" />
        <path d="M17 8v32" stroke="var(--canvas)" strokeWidth="6.4" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/** The wordmark ends in a prestige settlement square — a full stop, not punctuation. */
export function Wordmark({
  className,
  label = BRAND.wordmark,
  tone = "default",
}: {
  className?: string;
  label?: string;
  tone?: "default" | "inverse" | "mono" | "bone";
}) {
  const accent =
    tone === "bone" ? "bg-[var(--bank-cta-bg)]" : tone === "inverse" ? "bg-[var(--canvas)]" : "bg-brand";
  return (
    <span className={cn("inline-flex items-baseline gap-[3px]", className)}>
      <span className="text-[1.0625rem] font-semibold leading-none tracking-[-0.034em]">{label}</span>
      <span aria-hidden className={cn("mb-[1px] inline-block h-[3.5px] w-[3.5px]", accent)} />
    </span>
  );
}

export function Logo({
  size = 30,
  showParent = false,
  className,
  tone = "default",
}: {
  size?: number;
  showParent?: boolean;
  className?: string;
  tone?: "default" | "inverse" | "mono" | "bone";
}) {
  const parentColor = tone === "bone" ? "text-[var(--bank-text-main)]" : "text-ink-muted";
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <BrandMark size={size} tone={tone} />
      <span className="flex flex-col gap-[3px]">
        <Wordmark tone={tone} />
        {showParent && (
          <span className={cn("font-mono text-[0.5rem] font-medium uppercase leading-none tracking-[0.22em]", parentColor)}>
            {BRAND.parent}
          </span>
        )}
      </span>
    </span>
  );
}
