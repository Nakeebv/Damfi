import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CircleSlash, Info, Plus, Search, Wallet, Sun, Moon, Monitor } from "lucide-react";
import { BRAND } from "@/lib/brand";
import { Logo, BrandMark, BrandTile, Wordmark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Note, EmptyState, UnavailableState, ErrorState, SkeletonRows } from "@/components/states";
import { StatusWord, Money } from "@/components/finance/money";
import { AssetMark } from "@/components/finance/asset-mark";
import { CopyField } from "@/components/copy-field";
import { QrCode } from "@/components/finance/qr-code";
import { canAccessInternalSurfaces } from "@/lib/internal-access";

export const metadata: Metadata = {
  title: "Design system",
  robots: { index: false, follow: false },
};

/** The exact supplied palette, in the order the bank defines it. */
const PALETTE: { name: string; token: string; hex: string; note: string }[] = [
  { name: "Canvas", token: "--bank-canvas", hex: "#0F1F17", note: "Deep ground · dark theme · inverse sections" },
  { name: "Forest", token: "--bank-card-primary", hex: "#1E3A2E", note: "Prominent product surfaces · balance hero · active navigation" },
  { name: "Secondary forest", token: "--bank-card-secondary", hex: "#3D4337", note: "Secondary dark surfaces · contrast against forest" },
  { name: "Bone", token: "--bank-cta-bg", hex: "#C7CBB8", note: "Primary CTA · quiet neutral surfaces" },
  { name: "Bone text", token: "--bank-cta-text", hex: "#0F1F17", note: "Type on bone and on light canvas" },
  { name: "Prestige", token: "--bank-prestige-accent", hex: "#6B7F67", note: "Restrained accents · indicators · secondary emphasis" },
  { name: "Text main", token: "--bank-text-main", hex: "#C7CBB8", note: "Type on forest and canvas" },
];

const PAPER: { name: string; token: string; hex: string }[] = [
  { name: "Paper", token: "--canvas", hex: "#F6F5EF" },
  { name: "Card", token: "--surface", hex: "#FFFFFF" },
  { name: "Well", token: "--surface-2", hex: "#EFEFE7" },
  { name: "Line", token: "--line", hex: "12% ink" },
  { name: "Ink", token: "--ink", hex: "#0F1F17" },
  { name: "Ink muted", token: "--ink-muted", hex: "#5C6759" },
];

const TYPES = [
  { cls: "type-display", label: "Display · Plex Serif", text: "Your money. Your world." },
  { cls: "type-h1", label: "H1 · Plex Serif", text: "Account overview" },
  { cls: "type-h2", label: "H2 · Plex Serif", text: "Receiving accounts" },
  { cls: "type-h3", label: "H3 · Manrope", text: "Recent activity" },
  { cls: "type-body", label: "Body · Manrope", text: "Settled funds land in your balance and stay visible with their reference." },
  { cls: "type-small", label: "Small · 13", text: "Availability depends on your account and verification level." },
  { cls: "type-micro", label: "Micro · 11", text: "Reference · DF-2026-0001" },
];

export default async function DesignPage() {
  if (!(await canAccessInternalSurfaces())) notFound();

  const qr = await QrCode({ value: `${BRAND.url}/pay/damfi`, label: "DamFi receive link", size: 124 });

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-[var(--canvas)]/95">
        <div className="container-page flex h-[4.5rem] items-center justify-between gap-4">
          <Link href="/" aria-label={BRAND.product} className="focus-ring rounded-[var(--r-sm)]">
            <Logo size={26} />
          </Link>
          <div className="flex items-center gap-2">
            <span className="tag hidden sm:inline-flex">Internal · Design system</span>
            <Button asChild size="sm" variant="outline">
              <Link href="/app">Open app</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="container-page max-w-[68rem] overflow-x-clip py-12 lg:py-16">
        <div className="eyebrow">Design system · Forest Ledger</div>
        <h1 className="mt-3 max-w-[44rem] type-h1">Warm paper. Deep forest. Ledger clarity.</h1>
        <p className="mt-4 max-w-[46rem] text-[0.9375rem] leading-relaxed text-ink-muted">
          A system for an international account: a warm-white canvas, forest-green identity, bone CTAs and one editorial
          serif for statements. Surfaces are solid, borders are hairlines, and every financial figure uses tabular numerals.
          Colour is never the only carrier of meaning.
        </p>

        <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden border border-[var(--line)] bg-[var(--line)] sm:grid-cols-4">
          {[
            ["Typefaces", "Plex Serif · Manrope · Plex Mono"],
            ["Radius", "2 / 4 / 6 / 10 / 12 / 16"],
            ["Targets", "44px touch · visible focus"],
            ["Themes", "Paper light · forest dark"],
          ].map(([t, d]) => (
            <div key={t} className="bg-[var(--surface)] px-4 py-3">
              <dt className="font-mono text-[0.5625rem] uppercase tracking-[0.12em] text-ink-faint">{t}</dt>
              <dd className="mt-1 text-[0.8125rem] font-medium text-ink-2">{d}</dd>
            </div>
          ))}
        </dl>

        {/* 01 — identity */}
        <section className="mt-14">
          <SectionTitle n="01" title="Identity" note="Symbol · lockup · tile · wordmark" />
          <div className="mt-5 grid gap-px overflow-hidden border border-[var(--line)] bg-[var(--line)] sm:grid-cols-3">
            <div className="bg-[var(--surface)] p-6">
              <div className="eyebrow">Symbol</div>
              <div className="mt-4 flex items-end gap-5">
                <BrandMark size={54} />
                <BrandMark size={32} />
                <BrandMark size={20} />
                <BrandMark size={16} />
              </div>
              <p className="mt-4 text-[0.75rem] leading-relaxed text-ink-muted">The D/F ligature. One accent arm. Legible to 16&nbsp;px.</p>
            </div>
            <div className="bg-[var(--surface)] p-6">
              <div className="eyebrow">Lockup</div>
              <div className="mt-5 flex flex-col gap-4">
                <Logo size={30} showParent />
                <Logo size={24} />
              </div>
              <p className="mt-4 text-[0.75rem] leading-relaxed text-ink-muted">Product name first; Damcospace attribution below.</p>
            </div>
            <div className="bg-[var(--surface)] p-6">
              <div className="eyebrow">Tile · mono</div>
              <div className="mt-4 flex items-center gap-4">
                <BrandTile size={44} />
                <BrandMark size={30} tone="mono" className="text-ink" />
              </div>
              <div className="mt-4"><Wordmark /></div>
              <p className="mt-3 text-[0.75rem] leading-relaxed text-ink-muted">One-colour reproduction keeps the mark intact.</p>
            </div>
          </div>
        </section>

        {/* 02 — colour */}
        <section className="mt-14">
          <SectionTitle n="02" title="Colour" note="Exact supplied palette" />
          <p className="mt-4 max-w-[46rem] text-[0.8125rem] leading-relaxed text-ink-muted">
            These seven values are the brand foundation. They are applied as solid surfaces and text — never mixed into
            gradients and never used as a substitute for hierarchy.
          </p>
          <div className="mt-5 grid grid-cols-2 gap-px overflow-hidden border border-[var(--line)] bg-[var(--line)] sm:grid-cols-3 lg:grid-cols-4">
            {PALETTE.map((c) => (
              <div key={c.token} className="bg-[var(--surface)] p-3">
                <div
                  className="h-16 border border-[var(--line)]"
                  style={{ background: `var(${c.token})` }}
                />
                <div className="mt-2.5 text-[0.75rem] font-semibold text-ink">{c.name}</div>
                <div className="font-mono text-[0.625rem] text-ink-muted">{c.hex}</div>
                <div className="mt-1 text-[0.6875rem] leading-snug text-ink-faint">{c.note}</div>
              </div>
            ))}
            <div className="bg-[var(--surface-2)] p-3">
              <div className="h-16 border border-[var(--line)] bg-[var(--surface)]" />
              <div className="mt-2.5 text-[0.75rem] font-semibold text-ink">Application</div>
              <div className="mt-1 text-[0.6875rem] leading-snug text-ink-muted">
                Solid fills and solid type. No gradients, no transparency stacks, no unrelated accents.
              </div>
            </div>
          </div>

          <div className="mt-4 grid gap-px overflow-hidden border border-[var(--line)] bg-[var(--line)] sm:grid-cols-3">
            <div className="bg-[var(--bank-card-primary)] p-5 text-[var(--bank-text-main)]">
              <div className="font-mono text-[0.5625rem] uppercase tracking-[0.14em]">Forest · #1E3A2E</div>
              <div className="mt-2 font-display text-[1.35rem] font-semibold leading-tight">Balance and account statements.</div>
              <div className="mt-2 text-[0.75rem] leading-relaxed">Bone type on forest is the highest-emphasis pairing in the product.</div>
            </div>
            <div className="bg-[var(--bank-card-secondary)] p-5 text-[var(--bank-text-main)]">
              <div className="font-mono text-[0.5625rem] uppercase tracking-[0.14em]">Secondary · #3D4337</div>
              <div className="mt-2 font-display text-[1.35rem] font-semibold leading-tight">Quiet contrast beside forest.</div>
              <div className="mt-2 text-[0.75rem] leading-relaxed">Used only where a second dark surface is structurally useful.</div>
            </div>
            <div className="bg-[var(--bank-cta-bg)] p-5 text-[var(--bank-cta-text)]">
              <div className="font-mono text-[0.5625rem] uppercase tracking-[0.14em]">Bone · #C7CBB8</div>
              <div className="mt-2 font-display text-[1.35rem] font-semibold leading-tight">Primary actions and neutral ground.</div>
              <div className="mt-2 text-[0.75rem] leading-relaxed">Always paired with #0F1F17 type, never with white text.</div>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Note tone="positive" title="Semantic, not decorative">Positive is money in. It is always paired with a word and a sign.</Note>
            <Note tone="negative" title="Never colour alone">Status text and a dot carry the same information as the hue.</Note>
          </div>

          <div className="mt-8">
            <div className="eyebrow">Paper surfaces</div>
            <div className="mt-3 grid grid-cols-2 gap-px overflow-hidden border border-[var(--line)] bg-[var(--line)] sm:grid-cols-3 lg:grid-cols-6">
              {PAPER.map((c) => (
                <div key={c.name} className="bg-[var(--surface)] p-3">
                  <div className="h-10 border border-[var(--line)]" style={{ background: `var(${c.token})` }} />
                  <div className="mt-2 text-[0.6875rem] font-semibold text-ink">{c.name}</div>
                  <div className="font-mono text-[0.5625rem] text-ink-muted">{c.hex}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 03 — typography */}
        <section className="mt-14">
          <SectionTitle n="03" title="Typography" note="Plex Serif · Manrope · Plex Mono" />
          <div className="mt-5 divide-y divide-[var(--line)] border-y border-[var(--line)]">
            {TYPES.map((t) => (
              <div key={t.cls} className="grid gap-2 py-4 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-baseline sm:gap-6">
                <div className="eyebrow">{t.label}</div>
                <div className={t.cls}>{t.text}</div>
              </div>
            ))}
            <div className="grid gap-2 py-4 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-baseline sm:gap-6">
              <div className="eyebrow">Amounts · tabular</div>
              <div className="flex flex-wrap items-baseline gap-x-8 gap-y-2">
                <span className="amount-xl">$0.00</span>
                <Money value="0" asset="BTC" className="amount-lg" />
                <Money value="0" asset="USD" sign className="amount-md text-ink-muted" />
                <span className="font-mono text-[0.625rem] uppercase tracking-[0.1em] text-ink-faint">Specimen</span>
              </div>
            </div>
          </div>
          <p className="mt-3 max-w-[46rem] text-[0.75rem] leading-relaxed text-ink-muted">
            Editorial serif for headings and balances; Manrope for interface text; Plex Mono for references, tags and
            metadata. Financial figures use tabular numerals everywhere so columns never shift.
          </p>
        </section>

        {/* 04 — structure */}
        <section className="mt-14">
          <SectionTitle n="04" title="Structure" note="Hairlines · solid surfaces · sharp geometry" />
          <div className="mt-5 grid gap-px overflow-hidden border border-[var(--line)] bg-[var(--line)] sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Paper", "bg-[var(--surface)]", "Content cards, forms, tables."],
              ["Well", "bg-[var(--surface-2)]", "Inset groups, fills, secondary actions."],
              ["Forest", "bg-[var(--bank-card-primary)]", "Balance, profile, high-emphasis statements."],
              ["Bone", "bg-[var(--bank-cta-bg)]", "Primary action and selected neutral surfaces."],
            ].map(([name, bg, use]) => (
              <div key={name} className="bg-[var(--surface)] p-3">
                <div className={`h-16 border border-[var(--line)] ${bg}`} />
                <div className="mt-2 text-[0.75rem] font-semibold text-ink">{name}</div>
                <div className="mt-0.5 text-[0.6875rem] leading-snug text-ink-muted">{use}</div>
              </div>
            ))}
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="border border-[var(--line)] bg-[var(--surface)] p-5">
              <div className="eyebrow">Rule, not float</div>
              <p className="mt-2 text-[0.8125rem] leading-relaxed text-ink-muted">
                Panels are separated by 1&nbsp;px hairlines on paper. Elevation is reserved for menus, dialogs and sheets.
              </p>
            </div>
            <div className="border border-[var(--line)] bg-[var(--surface)] p-5">
              <div className="eyebrow">Radius scale</div>
              <div className="mt-2 flex items-center gap-2.5">
                {[2, 4, 6, 10, 12, 16].map((r) => (
                  <span key={r} className="h-9 w-9 border border-[var(--line)] bg-[var(--surface-2)]" style={{ borderRadius: r }} />
                ))}
              </div>
              <p className="mt-2 text-[0.6875rem] leading-snug text-ink-muted">Sharp ledger geometry. Panels 10–12, controls 4–6, tags 2.</p>
            </div>
          </div>
        </section>

        {/* 05 — controls */}
        <section className="mt-14">
          <SectionTitle n="05" title="Controls" note="44px targets · visible focus" />
          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            <div className="border border-[var(--line)] bg-[var(--surface)] p-6">
              <div className="eyebrow">Buttons</div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button>Primary <ArrowRight size={15} /></Button>
                <Button variant="outline">Outline</Button>
                <Button variant="secondary">Secondary</Button>
                <Button variant="ghost">Ghost</Button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button variant="destructive">Destructive</Button>
                <Button disabled>Disabled</Button>
                <Button size="lg">Large</Button>
                <Button size="sm">Small</Button>
                <Button size="icon" variant="outline" aria-label="Search"><Search size={16} /></Button>
                <Button size="icon-sm" variant="ghost" aria-label="Add"><Plus size={15} /></Button>
              </div>
              <p className="mt-4 text-[0.6875rem] leading-snug text-ink-muted">
                Bone fill for the primary action. Forest is reserved for surfaces; outline and ghost carry secondary weight.
              </p>
            </div>

            <div className="border border-[var(--line)] bg-[var(--surface)] p-6">
              <div className="eyebrow">Inputs & annotations</div>
              <div className="mt-4 space-y-3">
                <Input placeholder="you@example.com" aria-label="Example email" />
                <Input placeholder="Invalid value" aria-invalid aria-label="Invalid example" defaultValue="not-an-email" />
              </div>
              <div className="mt-4 flex flex-wrap gap-1.5">
                <Badge>Default</Badge>
                <Badge variant="brand">Brand</Badge>
                <Badge variant="positive">Verified</Badge>
                <Badge variant="warning">Pending</Badge>
                <Badge variant="destructive">Failed</Badge>
                <Badge variant="outline">Outline</Badge>
              </div>
            </div>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div className="border border-[var(--line)] bg-[var(--surface)] p-6">
              <div className="eyebrow">Status & assets</div>
              <div className="mt-3 flex flex-wrap gap-5">
                <StatusWord status="completed" />
                <StatusWord status="pending" />
                <StatusWord status="failed" />
                <StatusWord status="unknown" />
              </div>
              <div className="mt-5 eyebrow">Asset marks</div>
              <div className="mt-2 flex items-center gap-2">
                {(["USD", "EUR", "USDC", "BTC", "ETH"] as const).map((a) => <AssetMark key={a} asset={a} />)}
                <AssetMark asset="BTC" muted />
              </div>
            </div>
            <div className="border border-[var(--line)] bg-[var(--surface)] p-6">
              <div className="eyebrow">Copy field</div>
              <div className="mt-2 divide-y divide-[var(--line)]">
                <CopyField label="Account number" value="•••• 0000" />
                <CopyField label="Reference" value="DF-2026-0001" />
              </div>
            </div>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_auto]">
            <div className="border border-[var(--line)] bg-[var(--surface)] p-6">
              <div className="eyebrow">Theme</div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {[
                  { label: "Light", Icon: Sun },
                  { label: "Dark", Icon: Moon },
                  { label: "System", Icon: Monitor },
                ].map(({ label, Icon }) => (
                  <div key={label} className="flex flex-col items-center gap-1.5 border border-[var(--line)] px-3 py-3 text-ink-2">
                    <Icon size={15} strokeWidth={1.6} />
                    <span className="font-mono text-[0.5625rem] uppercase tracking-[0.1em]">{label}</span>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[0.6875rem] leading-snug text-ink-muted">
                Both themes are designed from the same palette. Dark mode is a forest ground, not an inverted light page.
              </p>
            </div>
            <div className="border border-[var(--line)] bg-[var(--surface)] p-5">
              <div className="eyebrow">QR receive</div>
              <div className="mt-3 flex items-center gap-4">
                <div className="border border-[var(--line)] p-2">{qr}</div>
                <p className="max-w-[12rem] text-[0.6875rem] leading-relaxed text-ink-muted">
                  Generated locally from the public receive link. No third-party image service sees the handle.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 06 — states */}
        <section className="mt-14">
          <SectionTitle n="06" title="States" note="Empty · unavailable · notice · feedback" />
          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            <div className="border border-[var(--line)] bg-[var(--surface)] p-6">
              <EmptyState icon={Wallet} title="No balances yet" description="Balances appear when a payment settles." compact />
            </div>
            <div className="border border-[var(--line)] bg-[var(--surface)] p-6">
              <ErrorState message="The request could not be completed. Retry when the connection is stable." />
            </div>
          </div>
          <div className="mt-4 space-y-4">
            <UnavailableState
              compact
              title="Conversion isn't available on this account"
              reason="The interface never pretends a conversion happened. The operation is refused until a real execution path exists."
            />
            <Note tone="warning" title="Truthful states">
              Pending, failed and unavailable are real states. The interface never substitutes a simulated success.
            </Note>
            <Note tone="brand" title="Reading the ledger">
              A pending state is a real state, not a progress decoration. It means no authoritative confirmation exists yet.
            </Note>
            <div className="border border-[var(--line)] bg-[var(--surface)] p-6">
              <div className="eyebrow">Loading</div>
              <SkeletonRows rows={3} className="mt-3" />
            </div>
          </div>
        </section>

        {/* 07 — motion & access */}
        <section className="mt-14">
          <SectionTitle n="07" title="Motion & access" note="120–320ms · reduced motion respected" />
          <div className="mt-5 grid gap-px overflow-hidden border border-[var(--line)] bg-[var(--line)] sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Press", "120ms — state change on tap or click."],
              ["Transition", "180ms — hover, focus, selection."],
              ["Entrance", "280ms — reveal on first paint, transform only."],
              ["Reduced motion", "Animations collapse to 0.001ms; no parallax or marquee."],
            ].map(([t, d]) => (
              <div key={t} className="bg-[var(--surface)] p-5">
                <div className="text-[0.8125rem] font-semibold text-ink">{t}</div>
                <p className="mt-1.5 text-[0.6875rem] leading-relaxed text-ink-muted">{d}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 grid gap-px overflow-hidden border border-[var(--line)] bg-[var(--line)] sm:grid-cols-3">
            {[
              ["Desktop", "1440 · 1280"],
              ["Tablet", "768"],
              ["Mobile", "390 · 360"],
            ].map(([t, d]) => (
              <div key={t} className="bg-[var(--surface)] p-5">
                <div className="font-mono text-[0.5625rem] uppercase tracking-[0.12em] text-ink-faint">{t}</div>
                <div className="mt-1 text-[0.8125rem] font-medium text-ink-2">{d}&nbsp;px</div>
              </div>
            ))}
          </div>
          <p className="mt-3 max-w-[46rem] text-[0.75rem] leading-relaxed text-ink-muted">
            Focus is always visible (2&nbsp;px brand ring, 2&nbsp;px offset). Touch targets are at least 44&nbsp;px.
            Tables scroll in their own region on narrow screens; the page itself never overflows horizontally.
          </p>
        </section>

        <section className="mt-14 border-t border-[var(--line)] pt-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="max-w-[36rem] text-[0.75rem] leading-relaxed text-ink-muted">
              Tokens live in <span className="num">src/app/globals.css</span>. Primitives live in{" "}
              <span className="num">src/components/ui</span>. Brand constants live in <span className="num">src/lib/brand.ts</span>.
              Provider and environment rules live in <span className="num">/docs</span>.
            </p>
            <div className="flex gap-2">
              <Button asChild variant="outline" size="sm"><Link href="/docs">Engineering reference</Link></Button>
              <Button asChild size="sm"><Link href="/app">See it in the product <ArrowRight size={14} /></Link></Button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

function SectionTitle({ n, title, note }: { n: string; title: string; note: string }) {
  return (
    <div className="flex items-end justify-between gap-4 border-b border-[var(--line)] pb-3">
      <div className="flex items-baseline gap-3">
        <span className="font-mono text-[0.6875rem] text-ink-faint">{n}</span>
        <h2 className="text-[1.0625rem] font-semibold text-ink">{title}</h2>
      </div>
      <span className="hidden font-mono text-[0.625rem] uppercase tracking-[0.1em] text-ink-faint sm:inline">{note}</span>
    </div>
  );
}
