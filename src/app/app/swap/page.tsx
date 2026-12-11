import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { CONVERSION_STATUS } from "@/lib/conversion";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";
export const metadata = { title: "Convert" };

export default async function ConvertPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <div className="max-w-[64rem]">
      <PageHeader
        eyebrow="Convert"
        title="Conversions"
        description="DamFi does not offer customer conversion. The screen remains here so the state of the capability is explicit rather than hidden."
      />

      <section className="mt-8 border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-[42rem]">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-[1.35rem] font-semibold tracking-[-0.02em] text-ink">Currency and asset conversion</h2>
              <span className="tag">Unavailable</span>
            </div>
            <p className="mt-3 text-[0.875rem] leading-relaxed text-ink-muted">{CONVERSION_STATUS.customerReason}</p>
            <p className="mt-2 text-[0.8125rem] leading-relaxed text-ink-muted">
              Internal DamFi transfers move the same asset between customers and never depend on a provider. They remain available
              from Send.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline"><Link href="/app/send">Send instead</Link></Button>
            <Button asChild variant="outline"><Link href="/app/wallet">View balances</Link></Button>
          </div>
        </div>
        <div className="mt-6 border-t border-[var(--line)] pt-4">
          <div className="eyebrow">Why this is unavailable</div>
          <p className="mt-2 max-w-[48rem] text-[0.8125rem] leading-relaxed text-ink-muted">{CONVERSION_STATUS.requiredProviderAction}</p>
        </div>
      </section>

      <p className="mt-6 border-t border-[var(--line)] pt-4 text-[0.75rem] leading-relaxed text-ink-muted">
        Circle Mint FX is a business-account treasury product. It moves Damcospace&apos;s own funds and cannot settle an
        individual customer&apos;s DamFi ledger balance. Indicative market prices are never used as an executable exchange rate.
      </p>
    </div>
  );
}
