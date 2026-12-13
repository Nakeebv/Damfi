import Link from "next/link";
import { ArrowDownLeft, ArrowRight, ArrowUpRight, Landmark, Wallet } from "lucide-react";
import { BRAND } from "@/lib/brand";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { ProductVisual } from "@/components/marketing/product-visual";

const CAPABILITIES = [
  {
    n: "01",
    icon: ArrowDownLeft,
    title: "Receive",
    body: "USD and EUR account details in your name, ready for client, platform and marketplace payments.",
  },
  {
    n: "02",
    icon: Wallet,
    title: "Hold",
    body: "Fiat, digital dollars and crypto in one ledger, valued at indicative reference rates.",
  },
  {
    n: "03",
    icon: ArrowUpRight,
    title: "Send",
    body: "Instant, free transfers to any DamFi tag — plus bank and mobile-money payouts in supported markets.",
  },
  {
    n: "04",
    icon: Landmark,
    title: "Spend",
    body: "Settle into local rails and everyday payment destinations wherever your life takes you.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-dvh bg-[var(--canvas)]">
      <header className="sticky top-0 z-50 border-b border-[var(--line)] bg-[var(--canvas)]/95">
        <div className="container-page flex h-[4.5rem] items-center justify-between gap-3 sm:gap-6">
          <Link href="/" aria-label={`${BRAND.product} home`} className="focus-ring rounded-[var(--r-sm)]">
            <Logo size={26} showParent />
          </Link>

          <nav className="hidden items-center gap-7 md:flex" aria-label="Marketing">
            <Link href="#product" className="font-mono text-[0.625rem] uppercase tracking-[0.14em] text-ink-muted transition-colors hover:text-ink">
              Product
            </Link>
            <Link href="#ledger" className="font-mono text-[0.625rem] uppercase tracking-[0.14em] text-ink-muted transition-colors hover:text-ink">
              The ledger
            </Link>
          </nav>

          <div className="flex items-center gap-1 sm:gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link href="/login">Sign in</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/signup">Open account</Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="border-b border-[var(--line)]">
          <div className="container-page grid items-center gap-14 py-14 lg:grid-cols-[1.03fr_0.97fr] lg:gap-16 lg:py-20">
            <div className="reveal">
              <div className="flex items-center gap-3">
                <span className="h-px w-8 bg-[var(--bank-prestige-accent)]" aria-hidden />
                <span className="font-mono text-[0.5625rem] uppercase tracking-[0.18em] text-[var(--ink-muted)]">
                  Global money account · A Damcospace product
                </span>
              </div>

              <h1 className="type-display mt-7 text-ink">
                Your money.
                <br />
                <em className="font-normal italic text-[var(--bank-prestige-accent)]">Your world.</em>
              </h1>

              <p className="mt-7 max-w-[31rem] text-[1.0625rem] leading-[1.65] text-ink-2">
                <span className="font-semibold text-ink">Receive globally. Spend locally.</span> One account for international
                receiving, digital assets and local settlement — built for a life that does not stop at a border.
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-3">
                <Button asChild size="lg">
                  <Link href="/signup">Open your account <ArrowRight size={16} /></Link>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <Link href="/login">Sign in <ArrowUpRight size={15} /></Link>
                </Button>
              </div>

              <div className="mt-12 flex flex-wrap items-center gap-x-8 gap-y-3 border-t border-[var(--line)] pt-5">
                <span className="font-mono text-[0.5625rem] uppercase tracking-[0.14em] text-ink-faint">Receive</span>
                <span className="font-mono text-[0.5625rem] uppercase tracking-[0.14em] text-ink-faint">Hold</span>
                <span className="font-mono text-[0.5625rem] uppercase tracking-[0.14em] text-ink-faint">Send</span>
                <span className="font-mono text-[0.5625rem] uppercase tracking-[0.14em] text-ink-faint">Spend</span>
              </div>
            </div>

            <div className="reveal reveal-delay-2">
              <ProductVisual />
            </div>
          </div>
        </section>

        {/* Capabilities */}
        <section id="product" className="container-page py-16 lg:py-24">
          <div className="flex flex-col justify-between gap-6 border-b border-[var(--line)] pb-8 lg:flex-row lg:items-end">
            <div>
              <div className="eyebrow">The account</div>
              <h2 className="mt-4 max-w-[34rem] type-h1">Four moves. One balance.</h2>
            </div>
            <p className="max-w-[24rem] text-[0.875rem] leading-relaxed text-ink-muted">
              A single ledger for the money you earn across borders, with one place for the details that matter.
            </p>
          </div>

          <div className="grid grid-cols-2 border-b border-[var(--line)] lg:grid-cols-4">
            {CAPABILITIES.map((c, i) => (
              <article
                key={c.title}
                className={`group border-b border-[var(--line)] px-4 py-6 sm:border-r sm:px-6 sm:py-8 lg:border-b-0 lg:py-10 ${i === 0 ? "lg:pl-0" : ""} ${i === 3 ? "lg:border-r-0 lg:pr-0" : ""}`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[0.5625rem] uppercase tracking-[0.16em] text-ink-faint">{c.n}</span>
                  <c.icon size={17} strokeWidth={1.6} className="text-[var(--bank-prestige-accent)]" />
                </div>
                <h3 className="mt-7 font-display text-[1.35rem] font-semibold tracking-[-0.02em] text-ink sm:mt-10 sm:text-[1.65rem]">{c.title}</h3>
                <p className="mt-2 text-[0.75rem] leading-relaxed text-ink-muted sm:mt-3 sm:text-[0.8125rem]">{c.body}</p>
              </article>
            ))}
          </div>
        </section>

        {/* The ledger */}
        <section id="ledger" className="bg-[var(--bank-canvas)] text-[var(--bank-text-main)] dark:border-y dark:border-[var(--line)] dark:bg-[var(--surface)]">
          <div className="container-page grid gap-12 py-16 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:gap-20 lg:py-24">
            <div>
              <div className="font-mono text-[0.5625rem] uppercase tracking-[0.18em] text-[rgba(199,203,184,0.72)]">The ledger</div>
              <h2 className="mt-5 max-w-[26rem] font-display text-[clamp(2rem,1.4rem+1.8vw,3rem)] font-semibold leading-[1.02] tracking-[-0.03em] text-[var(--bank-text-main)]">
                A clear record of every movement.
              </h2>
              <p className="mt-5 max-w-[27rem] text-[0.9375rem] leading-relaxed text-[rgba(199,203,184,0.7)]">
                Balances update only when money settles. Pending stays pending. Completed means confirmed. Your account is a
                statement of what actually happened, never an estimate.
              </p>
              <Button asChild size="lg" className="mt-8">
                <Link href="/signup">Start your ledger <ArrowRight size={16} /></Link>
              </Button>
            </div>

            <div className="border border-[rgba(199,203,184,0.2)] bg-[var(--bank-card-primary)] p-5 sm:p-7">
              <div className="flex items-center justify-between border-b border-[rgba(199,203,184,0.18)] pb-4">
                <span className="font-mono text-[0.5625rem] uppercase tracking-[0.16em] text-[rgba(199,203,184,0.72)]">Personal ledger</span>
                <span className="font-mono text-[0.5625rem] uppercase tracking-[0.16em] text-[rgba(199,203,184,0.72)]">2026</span>
              </div>
              <div className="py-12 text-center sm:py-16">
                <span className="mx-auto flex h-11 w-11 items-center justify-center border border-[rgba(199,203,184,0.24)] text-[var(--bank-text-main)]">
                  <Wallet size={18} strokeWidth={1.5} />
                </span>
                <p className="mt-5 font-display text-[1.6rem] font-semibold tracking-[-0.025em] text-[var(--bank-text-main)]">No entries yet.</p>
                <p className="mx-auto mt-2 max-w-[20rem] text-[0.8125rem] leading-relaxed text-[rgba(199,203,184,0.72)]">
                  When money enters or leaves your account, it appears here with its authoritative status.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[rgba(199,203,184,0.18)] pt-4">
                <span className="flex items-center gap-2 font-mono text-[0.5rem] uppercase tracking-[0.12em] text-[rgba(199,203,184,0.72)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--bank-cta-bg)]" /> Settlement records
                </span>
                <span className="font-mono text-[0.5rem] uppercase tracking-[0.12em] text-[rgba(199,203,184,0.72)]">USD · EUR · USDC</span>
              </div>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="border-y border-[var(--line)] bg-[var(--bank-cta-bg)] text-[var(--bank-cta-text)]">
          <div className="container-page flex flex-col items-start justify-between gap-8 py-12 sm:flex-row sm:items-center lg:py-16">
            <div>
              <div className="font-mono text-[0.5625rem] uppercase tracking-[0.16em] text-[rgba(15,31,23,0.72)]">Open an account</div>
              <h2 className="mt-3 max-w-[32rem] font-display text-[clamp(2rem,1.5rem+1.8vw,3rem)] font-semibold leading-[1.02] tracking-[-0.03em] text-[var(--bank-cta-text)]">
                One account. Move like a local.
              </h2>
            </div>
            <Button asChild size="lg" className="border-[var(--bank-canvas)] bg-[var(--bank-canvas)] text-[var(--bank-text-main)] hover:border-[var(--bank-card-primary)] hover:bg-[var(--bank-card-primary)]">
              <Link href="/signup">Get started <ArrowRight size={16} /></Link>
            </Button>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--line)]">
        <div className="container-page flex flex-col gap-7 py-9 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <Logo size={24} showParent />
            <span className="hidden font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-ink-faint sm:inline">
              © {new Date().getFullYear()} {BRAND.parentLegal}
            </span>
          </div>

          <nav className="flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-ink-muted" aria-label="Footer">
            <Link href="/signup" className="transition-colors hover:text-ink">Create account</Link>
            <Link href="/login" className="transition-colors hover:text-ink">Sign in</Link>
            <a href={`mailto:${BRAND.supportEmail}`} className="transition-colors hover:text-ink">Support</a>
            <a href={`mailto:${BRAND.legalEmail}`} className="transition-colors hover:text-ink">Legal</a>
          </nav>
        </div>
        <div className="container-page border-t border-[var(--line)] py-4">
          <p className="max-w-[54rem] text-[0.625rem] leading-relaxed text-ink-faint">{BRAND.disclaimer}</p>
        </div>
      </footer>
    </div>
  );
}
