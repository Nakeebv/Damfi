import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, CircleSlash } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { BRAND } from "@/lib/brand";

export function UnavailableFeature({
  index,
  eyebrow,
  title,
  description,
  heading,
  body,
  links,
}: {
  index: string;
  eyebrow: string;
  title: string;
  description: string;
  heading: string;
  body: string;
  links: { href: string; label: string }[];
}) {
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader eyebrow={eyebrow} title={title} description={description} />

      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr] lg:items-start">
        <section className="bg-[var(--bank-cta-bg)] p-6 text-[var(--bank-cta-text)] sm:p-10">
          <div className="flex items-start justify-between gap-6">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center border border-[rgba(15,31,23,0.25)]">
                <CircleSlash size={16} strokeWidth={1.6} />
              </span>
              <span className="font-mono text-[0.5625rem] uppercase tracking-[0.14em] text-[rgba(15,31,23,0.72)]">Not available</span>
            </div>
            <span className="font-display text-[3rem] font-semibold leading-none tracking-[-0.05em] text-[rgba(15,31,23,0.55)]">{index}</span>
          </div>

          <h2 className="mt-10 max-w-[28rem] font-display text-[clamp(1.8rem,1.4rem+1.4vw,2.5rem)] font-semibold leading-[1.05] tracking-[-0.03em] text-[var(--bank-cta-text)]">
            {heading}
          </h2>
          <p className="mt-3 max-w-[28rem] text-[0.875rem] leading-relaxed text-[rgba(15,31,23,0.72)]">{body}</p>
          <Button asChild variant="outline" className="mt-7 border-[rgba(15,31,23,0.32)] text-[var(--bank-cta-text)] hover:border-[var(--bank-cta-text)] hover:bg-[rgba(15,31,23,0.06)]">
            <a href={`mailto:${BRAND.supportEmail}`}>Contact support</a>
          </Button>
        </section>

        <aside className="panel p-6">
          <div className="font-mono text-[0.5625rem] uppercase tracking-[0.14em] text-ink-muted">What you can do</div>
          <ul className="mt-4 divide-y divide-[var(--line)] border-t border-[var(--line)]">
            {links.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="group flex items-center justify-between gap-4 py-3.5 text-[0.8125rem] font-medium text-ink transition-colors hover:text-[var(--bank-prestige-accent)]">
                  {link.label}
                  <ArrowRight size={14} className="text-ink-faint transition-transform group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-5 text-[0.75rem] leading-relaxed text-ink-muted">
            Your balances, receiving details and transfers remain available.
          </p>
        </aside>
      </div>
    </div>
  );
}
