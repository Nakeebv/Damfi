import { ArrowDownLeft, ArrowUpRight, Landmark, Wallet } from "lucide-react";
import { BrandMark } from "@/components/brand/logo";

const SUMMARY = [
  { label: "Balances", value: "Appear when a payment settles" },
  { label: "Activity", value: "Every movement, with its status" },
  { label: "Receiving", value: "USD and EUR details in your name" },
];

const MOVES = [
  { label: "Receive", icon: ArrowDownLeft },
  { label: "Send", icon: ArrowUpRight },
  { label: "Hold", icon: Wallet },
  { label: "Spend", icon: Landmark },
];

/**
 * A branded account brief for the public hero.
 *
 * It is a composition, not a screenshot: no customer identity, balance,
 * account number, transaction or provider status. The only financial statement
 * is the real empty-ledger state.
 */
export function ProductVisual() {
  return (
    <div className="relative mx-auto w-full max-w-[34rem]" aria-hidden data-testid="product-visual">
      <div className="relative bg-[var(--bank-card-primary)] p-2.5 sm:p-3">
        <div className="border border-[rgba(199,203,184,0.22)] px-5 py-6 sm:px-7 sm:py-8">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2.5">
              <BrandMark size={24} tone="bone" />
              <span className="font-display text-[1rem] font-semibold tracking-[-0.02em] text-[var(--bank-text-main)]">DamFi</span>
            </span>
            <span className="font-mono text-[0.5rem] uppercase tracking-[0.18em] text-[rgba(199,203,184,0.72)]">
              Private client / 01
            </span>
          </div>

          <h2 className="mt-12 font-display text-[2.15rem] font-semibold leading-[0.98] tracking-[-0.035em] text-[var(--bank-text-main)] sm:text-[2.6rem]">
            One ledger.
            <br />
            Every currency.
          </h2>
          <p className="mt-3 max-w-[22rem] text-[0.8125rem] leading-relaxed text-[rgba(199,203,184,0.7)]">
            Receive globally. Hold what you earn. Send and settle from one account.
          </p>

          <div className="mt-8 bg-[var(--bank-cta-bg)] p-4 text-[var(--bank-cta-text)] sm:p-5">
            <div className="flex items-start justify-between gap-4 border-b border-[rgba(15,31,23,0.18)] pb-3">
              <span className="font-mono text-[0.5rem] uppercase tracking-[0.16em] text-[rgba(15,31,23,0.72)]">Account summary</span>
              <span className="font-mono text-[0.5rem] uppercase tracking-[0.12em] text-[rgba(15,31,23,0.72)]">USD · EUR · USDC</span>
            </div>
            <div className="divide-y divide-[rgba(15,31,23,0.14)]">
              {SUMMARY.map((row) => (
                <div key={row.label} className="flex items-baseline justify-between gap-4 py-3">
                  <span className="text-[0.75rem] font-semibold">{row.label}</span>
                  <span className="max-w-[14rem] text-right text-[0.6875rem] leading-snug text-[rgba(15,31,23,0.7)]">{row.value}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 grid grid-cols-4 gap-1.5">
              {MOVES.map((move) => (
                <span key={move.label} className="flex flex-col items-center gap-1.5 border border-[rgba(15,31,23,0.18)] px-1 py-2">
                  <move.icon size={14} strokeWidth={1.8} />
                  <span className="font-mono text-[0.5rem] uppercase tracking-[0.08em]">{move.label}</span>
                </span>
              ))}
            </div>
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-[rgba(199,203,184,0.2)] pt-4">
            <span className="font-mono text-[0.5rem] uppercase tracking-[0.16em] text-[rgba(199,203,184,0.72)]">A Damcospace product</span>
            <span className="font-mono text-[0.5rem] uppercase tracking-[0.16em] text-[rgba(199,203,184,0.72)]">Est. 2026</span>
          </div>
        </div>
      </div>

    </div>
  );
}
