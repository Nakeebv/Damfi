import Link from "next/link";
import type { ReactNode } from "react";
import { requireAdmin } from "@/lib/admin-access";
import { Logo } from "@/components/brand/logo";

const NAV = [
  ["/admin", "Overview"],
  ["/admin/control-plane", "Control plane"],
  ["/admin/roles", "Roles"],
  ["/admin/users", "Customers"],
  ["/admin/circle", "Circle operations"],
  ["/admin/noah", "Noah fiat"],
  ["/admin/noah/webhooks", "Noah webhooks"],
  ["/admin/readiness", "Production readiness"],
  ["/admin/circle/configuration", "Configuration"],
  ["/admin/circle/capabilities", "Capabilities"],
  ["/admin/circle/security", "Security"],
  ["/admin/circle/wallets", "Wallets"],
  ["/admin/circle/liquidity", "Treasury"],
  ["/admin/circle/tracking", "Tracking"],
  ["/admin/circle/providers", "Providers"],
  ["/admin/circle/withdrawals", "Withdrawals"],
  ["/admin/circle/webhooks", "Webhooks"],
  ["/admin/circle/reconciliation", "Reconciliation"],
  ["/admin/circle/mint", "Circle Mint"],
  ["/admin/pricing", "Pricing & fees"],
  ["/admin/revenue", "Revenue"],
  ["/admin/ledger", "Ledger"],
  ["/admin/customer-balances", "Customer balances"],
  ["/admin/statements", "Statements"],
  ["/admin/receipts", "Receipts"],
  ["/admin/audit", "Audit logs"],
] as const;

export const metadata = {
  title: "DamFi administration",
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireAdmin();
  return (
    <div className="min-h-dvh bg-[var(--canvas)]">
      <header className="border-b border-[var(--line)] bg-[var(--surface)]">
        <div className="mx-auto flex h-[4.5rem] max-w-[90rem] items-center justify-between gap-4 px-4 lg:px-8">
          <div className="flex items-center gap-4">
            <Link href="/admin" aria-label="DamFi administration"><Logo size={24} showParent /></Link>
            <span className="hidden font-mono text-[0.5625rem] uppercase tracking-[0.14em] text-ink-faint sm:inline">Administration</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden font-mono text-[0.5625rem] text-ink-muted sm:inline">{user.email}</span>
            <Link href="/app" className="font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-ink-muted hover:text-ink">Customer app</Link>
          </div>
        </div>
      </header>
      <div className="mx-auto flex max-w-[90rem] flex-col lg:flex-row">
        <aside className="border-b border-[var(--line)] bg-[var(--surface)] lg:min-h-[calc(100dvh-4.5rem)] lg:w-[16rem] lg:border-b-0 lg:border-r">
          <nav className="flex gap-1 overflow-x-auto p-3 lg:flex-col" aria-label="Administration">
            {NAV.map(([href, label]) => (
              <Link key={href} href={href} className="shrink-0 px-3 py-2 font-mono text-[0.5625rem] uppercase tracking-[0.08em] text-ink-muted hover:bg-[var(--surface-2)] hover:text-ink lg:text-[0.625rem]">
                {label}
              </Link>
            ))}
          </nav>
        </aside>
        <main className="min-w-0 flex-1 px-4 py-8 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
