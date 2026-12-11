import { requireAdmin } from "@/lib/admin-access";
import { calculateFee, getActivePricing, PRICING_SERVICES, PRICING_BOUNDS, SERVICE_LABEL } from "@/lib/pricing";
import { savePricing } from "./actions";

export const dynamic = "force-dynamic";

export default async function PricingPage() {
  await requireAdmin();
  const pricing = await getActivePricing();

  return (
    <div className="max-w-[80rem]">
      <div className="eyebrow">Pricing &amp; fees</div>
      <h1 className="mt-3 type-h1">Customer pricing</h1>
      <p className="mt-3 max-w-[46rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        One server-side schedule for every rail. Saving creates a new version and deactivates the previous one; completed
        transactions keep their own fee snapshot. Values are DamFi customer pricing, not Noah provider costs.
      </p>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)] p-4">
        <div className="eyebrow">Engine check — ACH and FedNow</div>
        <div className="mt-2 flex flex-wrap gap-x-8 gap-y-2 font-mono text-[0.6875rem] text-ink-2">
          {[100, 1000, 5000].map((amount) => (
            <span key={amount}>USD {amount.toLocaleString()} → ACH {calculateFee(pricing.ach, amount).toFixed(2)} · FedNow {calculateFee(pricing.fednow, amount).toFixed(2)}</span>
          ))}
        </div>
        <p className="mt-2 text-[0.6875rem] text-ink-muted">Calculated by the server-side engine; not yet applied to a transaction because no payout rail can currently be executed at Noah.</p>
      </section>

      <div className="mt-8 space-y-4">
        {PRICING_SERVICES.map((service) => {
          const rule = pricing[service];
          const bounds = PRICING_BOUNDS[service];
          const isDefault = rule.createdBy === "system-default";
          return (
            <section key={service} className="border border-[var(--line)] bg-[var(--surface)]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3">
                <div>
                  <div className="text-[0.875rem] font-semibold text-ink">{SERVICE_LABEL[service]}</div>
                  <div className="mt-0.5 font-mono text-[0.5625rem] uppercase tracking-[0.08em] text-ink-faint">
                    version {rule.version} · {isDefault ? "initial schedule, not yet saved" : `saved by ${rule.createdBy}`}
                  </div>
                </div>
                <span className="tag">{isDefault ? "Default" : "Active"}</span>
              </div>
              <form action={savePricing} className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-7">
                <input type="hidden" name="service" value={service} />
                <label className="text-[0.6875rem] text-ink-muted">Percent
                  <input name="pct" type="number" step="0.0001" min={bounds.pct[0]} max={bounds.pct[1]} defaultValue={rule.pct} className="mt-1 h-10 w-full border border-[var(--line-strong)] bg-[var(--surface)] px-2 text-[0.8125rem] text-ink" />
                </label>
                <label className="text-[0.6875rem] text-ink-muted">Flat
                  <input name="flat" type="number" step="0.01" min={bounds.flat[0]} max={bounds.flat[1]} defaultValue={rule.flat} className="mt-1 h-10 w-full border border-[var(--line-strong)] bg-[var(--surface)] px-2 text-[0.8125rem] text-ink" />
                </label>
                <label className="text-[0.6875rem] text-ink-muted">Min fee
                  <input name="minFee" type="number" step="0.01" defaultValue={rule.minFee ?? ""} className="mt-1 h-10 w-full border border-[var(--line-strong)] bg-[var(--surface)] px-2 text-[0.8125rem] text-ink" />
                </label>
                <label className="text-[0.6875rem] text-ink-muted">Max fee
                  <input name="maxFee" type="number" step="0.01" defaultValue={rule.maxFee ?? ""} className="mt-1 h-10 w-full border border-[var(--line-strong)] bg-[var(--surface)] px-2 text-[0.8125rem] text-ink" />
                </label>
                <label className="text-[0.6875rem] text-ink-muted">Min amount
                  <input name="minAmount" type="number" step="0.01" defaultValue={rule.minAmount ?? ""} className="mt-1 h-10 w-full border border-[var(--line-strong)] bg-[var(--surface)] px-2 text-[0.8125rem] text-ink" />
                </label>
                <label className="text-[0.6875rem] text-ink-muted">Max amount
                  <input name="maxAmount" type="number" step="0.01" defaultValue={rule.maxAmount ?? ""} className="mt-1 h-10 w-full border border-[var(--line-strong)] bg-[var(--surface)] px-2 text-[0.8125rem] text-ink" />
                </label>
                <label className="text-[0.6875rem] text-ink-muted">Reason (required)
                  <input name="reason" required maxLength={500} placeholder="Why this changes" className="mt-1 h-10 w-full border border-[var(--line-strong)] bg-[var(--surface)] px-2 text-[0.8125rem] text-ink" />
                </label>
                <div className="sm:col-span-2 lg:col-span-7">
                  <button type="submit" className="h-10 border border-[var(--bank-cta-bg)] bg-[var(--bank-cta-bg)] px-4 text-[0.8125rem] font-semibold text-[var(--bank-cta-text)]">Save new version</button>
                </div>
              </form>
            </section>
          );
        })}
      </div>
    </div>
  );
}
