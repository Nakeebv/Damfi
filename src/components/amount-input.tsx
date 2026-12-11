"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";
import { ASSETS, fmtAmount, type AssetCode } from "@/lib/assets";
import { AssetMark } from "./finance/asset-mark";

export function AmountInput({
  label = "Amount",
  asset,
  value,
  onChange,
  available,
  onMax,
  quick = [],
  error,
  hint,
  disabled,
  usdValue,
  autoFocus,
  className,
}: {
  label?: string;
  asset: AssetCode;
  value: string;
  onChange: (next: string) => void;
  available?: number;
  onMax?: () => void;
  quick?: { label: string; value: string }[];
  error?: string | null;
  hint?: string;
  disabled?: boolean;
  usdValue?: number | null;
  autoFocus?: boolean;
  className?: string;
}) {
  const id = useId();
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ");

  function handle(next: string) {
    const cleaned = next.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1");
    onChange(cleaned);
  }

  return (
    <div className={className}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="font-mono text-[0.625rem] uppercase tracking-[0.1em] text-ink-muted">
          {label}
        </label>
        {typeof available === "number" ? (
          <span className="flex items-center gap-2 text-[0.6875rem] text-ink-muted">
            <span>
              Available <span className="num text-ink-2">{fmtAmount(available, asset)}</span>
            </span>
            {onMax ? (
              <button
                type="button"
                onClick={onMax}
                className="focus-ring border border-[var(--line)] px-1.5 py-0.5 font-mono text-[0.5625rem] uppercase tracking-[0.08em] text-ink-2 transition-colors hover:border-[var(--ink)] hover:text-ink"
                disabled={disabled}
              >
                Max
              </button>
            ) : null}
          </span>
        ) : null}
      </div>

      <div
        className={cn(
          "mt-2 flex items-center gap-3 border bg-[var(--surface)] px-4 py-3 transition-colors",
          error ? "border-negative" : "border-[var(--line-strong)] focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/15",
          disabled && "opacity-60",
        )}
      >
        <input
          id={id}
          value={value}
          onChange={(e) => handle(e.target.value)}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          disabled={disabled}
          autoFocus={autoFocus}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy || undefined}
          className="font-display min-w-0 flex-1 bg-transparent text-[2rem] font-semibold leading-none tracking-[-0.035em] text-ink outline-none placeholder:text-ink-faint/60"
        />
        <span className="flex shrink-0 items-center gap-2">
          <AssetMark asset={asset} size={24} />
          <span className="font-mono text-[0.75rem] font-medium text-ink-2">{ASSETS[asset].code}</span>
        </span>
      </div>

      <div className="mt-2 flex items-start justify-between gap-4">
        <div className="min-w-0">
          {error ? (
            <p id={`${id}-error`} className="text-[0.75rem] font-medium text-negative">
              {error}
            </p>
          ) : hint ? (
            <p id={`${id}-hint`} className="text-[0.75rem] text-ink-muted">
              {hint}
            </p>
          ) : null}
        </div>
        {typeof usdValue === "number" && Number(value) > 0 ? (
          <p className="num shrink-0 text-[0.75rem] text-ink-muted">≈ {fmtAmount(usdValue, "USD")}</p>
        ) : null}
      </div>

      {quick.length ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {quick.map((q) => (
            <button
              key={q.label}
              type="button"
              onClick={() => onChange(q.value)}
              disabled={disabled}
              className="focus-ring border border-[var(--line)] px-2 py-1 font-mono text-[0.625rem] text-ink-muted transition-colors hover:border-[var(--ink)] hover:text-ink"
            >
              {q.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
