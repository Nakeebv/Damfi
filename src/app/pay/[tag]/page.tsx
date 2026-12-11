import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { BRAND } from "@/lib/brand";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { ArrowUpRight, AtSign, ShieldCheck } from "lucide-react";
import { countryName, isoCode } from "@/lib/geo";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ tag: string }> }): Promise<Metadata> {
  const { tag } = await params;
  return {
    title: `Send to @${tag}`,
    description: `Send money to @${tag} on DamFi.`,
    robots: { index: false, follow: false },
  };
}

export default async function PayPage({ params }: { params: Promise<{ tag: string }> }) {
  const { tag } = await params;
  const handle = tag.replace(/^@/, "").toLowerCase();
  if (!/^[a-z0-9]{2,32}$/.test(handle)) notFound();

  const [user] = await db
    .select({ fullName: users.fullName, tag: users.tag, country: users.country })
    .from(users)
    .where(eq(users.tag, handle))
    .limit(1);
  if (!user) notFound();

  const first = user.fullName.split(" ")[0];

  return (
    <main className="flex min-h-dvh flex-col bg-[var(--canvas)]">
      <header className="border-b border-[var(--line)]">
        <div className="container-page flex h-[4.5rem] items-center justify-between">
          <Link href="/" aria-label={BRAND.product}><Logo size={25} showParent /></Link>
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm"><Link href="/login">Sign in</Link></Button>
            <Button asChild size="sm"><Link href="/signup">Open account</Link></Button>
          </div>
        </div>
      </header>

      <div className="container-page flex flex-1 items-center justify-center py-14">
        <div className="w-full max-w-[34rem] border border-[var(--line)] bg-[var(--surface)]">
          <div className="flex items-center justify-between border-b border-[var(--line)] px-6 py-4 sm:px-8">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center border border-[var(--line)] text-[var(--bank-prestige-accent)]">
                <AtSign size={16} />
              </span>
              <span className="font-mono text-[0.5625rem] uppercase tracking-[0.16em] text-ink-muted">Payment request / 01</span>
            </div>
            <span className="font-mono text-[0.5rem] uppercase tracking-[0.12em] text-ink-faint">DamFi</span>
          </div>

          <div className="px-6 py-8 sm:px-8 sm:py-10">
            <div className="eyebrow">Send money</div>
            <h1 className="mt-3 break-words font-display text-[clamp(2rem,1.5rem+1.6vw,2.9rem)] font-semibold leading-[1.02] tracking-[-0.035em] text-ink">
              @{user.tag}
            </h1>
            <p className="mt-3 max-w-[26rem] text-[0.875rem] leading-relaxed text-ink-muted">
              {first} receives money inside DamFi. Sign in to send USD, EUR, USDC, BTC or ETH instantly and without a transfer fee.
            </p>

            <dl className="mt-7 divide-y divide-[var(--line)] border-y border-[var(--line)]">
              <div className="flex items-center justify-between gap-4 py-3.5">
                <dt className="font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-ink-muted">Recipient</dt>
                <dd className="text-[0.8125rem] font-medium text-ink">{user.fullName}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3.5">
                <dt className="font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-ink-muted">Handle</dt>
                <dd className="mono text-[0.8125rem] font-medium text-ink">@{user.tag}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3.5">
                <dt className="font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-ink-muted">Region</dt>
                <dd className="font-mono text-[0.6875rem] text-ink-2">{isoCode(user.country)} · {countryName(user.country)}</dd>
              </div>
            </dl>

            <div className="mt-7 flex flex-col gap-2 sm:flex-row">
              <Button asChild className="flex-1">
                <Link href="/login">Sign in to send <ArrowUpRight size={15} /></Link>
              </Button>
              <Button asChild variant="outline" className="flex-1">
                <Link href="/signup">Create an account</Link>
              </Button>
            </div>

            <p className="mt-6 flex items-start gap-2 text-[0.6875rem] leading-relaxed text-ink-muted">
              <ShieldCheck size={13} className="mt-0.5 shrink-0" />
              Sending requires a signed-in account and an available balance. DamFi never asks for a password, seed phrase or card details on a payment page.
            </p>
          </div>
        </div>
      </div>

      <footer className="border-t border-[var(--line)]">
        <div className="container-page py-5 text-[0.625rem] leading-relaxed text-ink-faint">
          {BRAND.parentLegal} · {BRAND.disclaimer}
        </div>
      </footer>
    </main>
  );
}
