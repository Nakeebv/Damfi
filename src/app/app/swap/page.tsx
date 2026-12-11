import Link from "next/link";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { virtualAccounts } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isNoahLive, noahApi } from "@/lib/noah";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";
export const metadata = { title: "Convert" };

type Status = { state: "available" | "blocked" | "unavailable" | "setup"; detail: string };

async function providerContext() {
  if (!isNoahLive()) {
    return { model: null as string | null, usdc: 0, error: "Provider is not configured." };
  }
  try {
    const user = await getCurrentUser();
    if (!user) return { model: null, usdc: 0, error: "Sign in required." };
    const [customer, balances] = await Promise.all([noahApi.customer(user.id), noahApi.balances()]);
    const model = customer.Verifications?.EntityVerifications?.find((v) => v.Model)?.Model ?? null;
    const usdc = Number(balances.Items.find((b) => b.CryptoCurrency === "USDC_TEST" || b.CryptoCurrency === "USDC")?.Available ?? 0);
    return { model, usdc, error: null };
  } catch {
    return { model: null, usdc: 0, error: "Provider capability could not be verified." };
  }
}

export default async function ConvertPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const [accounts, provider] = await Promise.all([
    db.select().from(virtualAccounts).where(and(eq(virtualAccounts.userId, user.id), eq(virtualAccounts.demo, "false"))),
    providerContext(),
  ]);
  const hasUsd = accounts.some((a) => a.currency === "USD");
  const standard = provider.model === "Standard";
  const usdcFunded = provider.usdc > 0;

  const cards: { title: string; status: Status; action: React.ReactNode }[] = [
    {
      title: "Bank deposit → crypto",
      status: {
        state: hasUsd ? "setup" : "unavailable",
        detail: hasUsd
          ? "USD bank details exist, but this fiat-to-crypto workflow currently settles to a platform-controlled destination, not a verified customer-controlled wallet. DamFi must not treat a bank deposit as a USD ledger balance or a customer crypto balance until a customer destination is configured and the provider lifecycle is verified."
          : "No eligible USD bank account exists. Open Receive to check availability.",
      },
      action: <Button asChild variant="outline"><Link href="/app/receive">Review receiving</Link></Button>,
    },
    {
      title: "Crypto deposit → fiat payout",
      status: {
        state: standard && usdcFunded ? "setup" : "blocked",
        detail: standard
          ? usdcFunded
            ? "The Standard workflow is documented, but a payout form session and generated deposit address still need to be created and verified."
            : "Noah reports a zero USDC_TEST business balance. The provider cannot prepare the payout session or create the generated deposit address until test liquidity is issued by the Noah account manager."
          : "This account is not on Noah's Standard model.",
      },
      action: <Button asChild variant="outline"><Link href="/app/wallet">View portfolio</Link></Button>,
    },
    {
      title: "Direct crypto-to-fiat sell",
      status: {
        state: standard ? "unavailable" : "blocked",
        detail: standard
          ? "The designated customer is Standard model. Direct sell is not the documented workflow for this customer; the Standard onchain-deposit workflow is required."
          : "Direct sell requires a documented provider entitlement and a Reliance-model customer.",
      },
      action: <Button asChild variant="outline"><Link href="/app/send/bank">Open payout flow</Link></Button>,
    },
    {
      title: "Internal balance exchange",
      status: {
        state: "unavailable",
        detail: "Noah does not document an API that converts an existing DamFi fiat ledger balance into another fiat or crypto balance. DamFi does not invent an internal exchange rate.",
      },
      action: <Button asChild variant="outline"><Link href="/app/activity">View activity</Link></Button>,
    },
  ];

  return (
    <div className="max-w-[64rem]">
      <PageHeader eyebrow="Convert" title="Conversions" description="Different conversion products have different provider workflows. DamFi shows the actual state of each one instead of disabling them together." />
      <div className="mt-8 space-y-3">
        {cards.map((card) => (
          <section key={card.title} className="border border-[var(--line)] bg-[var(--surface)] p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-[42rem]">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-[1.35rem] font-semibold tracking-[-0.02em] text-ink">{card.title}</h2>
                  <span className="tag">{card.status.state}</span>
                </div>
                <p className="mt-2 text-[0.8125rem] leading-relaxed text-ink-muted">{card.status.detail}</p>
              </div>
              {card.action}
            </div>
          </section>
        ))}
      </div>
      {provider.error ? <p className="mt-4 text-[0.75rem] text-ink-muted">Provider check: {provider.error}</p> : null}
      <p className="mt-6 border-t border-[var(--line)] pt-4 text-[0.75rem] leading-relaxed text-ink-muted">
        A provider quote or preparation response is not a completed conversion. DamFi posts accounts only from the documented provider lifecycle and never uses indicative prices as executable rates.
      </p>
    </div>
  );
}
