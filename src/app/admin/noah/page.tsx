import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { providerQuotes, providerWorkflows, transactions, users, virtualAccounts } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-access";
import { publicNoahConfig } from "@/lib/noah/config";
import { AdminAction } from "../circle/action-button";

export const dynamic = "force-dynamic";

export default async function NoahAdminPage() {
  await requireAdmin();
  const config = publicNoahConfig();
  const [accounts, fiatTx, payouts, quotes, workflows] = await Promise.all([
    db
      .select({ account: virtualAccounts, email: users.email, name: users.fullName, country: users.country })
      .from(virtualAccounts)
      .leftJoin(users, eq(users.id, virtualAccounts.userId))
      .orderBy(desc(virtualAccounts.createdAt))
      .limit(200),
    db
      .select({ tx: transactions, email: users.email })
      .from(transactions)
      .leftJoin(users, eq(users.id, transactions.userId))
      .where(eq(transactions.provider, "noah"))
      .orderBy(desc(transactions.createdAt))
      .limit(100),
    db
      .select({ tx: transactions, email: users.email })
      .from(transactions)
      .leftJoin(users, eq(users.id, transactions.userId))
      .where(eq(transactions.kind, "payout"))
      .orderBy(desc(transactions.createdAt))
      .limit(100),
    db.select({ n: sql<number>`count(*)::int` }).from(providerQuotes),
    db.select({ n: sql<number>`count(*)::int` }).from(providerWorkflows),
  ]);

  const active = accounts.filter((row) => row.account.demo === "false");
  const pendingTx = fiatTx.filter((row) => row.tx.status === "pending").length;

  return (
    <div className="max-w-[96rem]">
      <div className="eyebrow">Fiat operations</div>
      <h1 className="mt-3 type-h1">Noah fiat</h1>
      <p className="mt-3 max-w-[60rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Noah owns fiat accounts, fiat deposits and fiat payouts. This page reads persisted configuration and provider evidence
        only; it does not call Noah and never renders credentials or signing material.
      </p>

      <div className="mt-8 grid grid-cols-2 gap-px border border-[var(--line)] bg-[var(--line)] sm:grid-cols-3 lg:grid-cols-5">
        {[
          ["Provider", config.configured ? "Configured" : "Not configured"],
          ["Environment", config.environment],
          ["Fiat accounts", active.length],
          ["Pending fiat", pendingTx],
          ["Payouts", payouts.length],
        ].map(([label, value]) => (
          <div key={String(label)} className="bg-[var(--surface)] p-4">
            <div className="font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-ink-faint">{label}</div>
            <div className="mt-2 text-[1.15rem] font-semibold text-ink">{value}</div>
          </div>
        ))}
      </div>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Provider configuration</div>
        <dl className="divide-y divide-[var(--line)] px-4 text-[0.8125rem]">
          {[
            ["API key", config.apiKeyConfigured ? "Present" : "Missing"],
            ["Signing key", config.signingKeyConfigured ? "Present" : "Missing"],
            ["Webhook public key", config.webhookKeyConfigured ? "Present" : "Missing"],
            ["Settlement address", config.settlementAddressConfigured ? "Configured" : "Missing / placeholder"],
            ["Customer fiat product confirmed", config.customerFiatAccountsConfirmed ? "Yes" : "No — on-ramp only"],
            ["Deposit network", config.depositNetwork],
            ["API base", config.baseUrl],
            ["Quotes recorded", String(quotes[0]?.n ?? 0)],
            ["Workflow records", String(workflows[0]?.n ?? 0)],
          ].map(([key, value]) => (
            <div key={key} className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-ink-muted">{key}</dt>
              <dd className="font-mono text-[0.6875rem] text-ink-2">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="border-t border-[var(--line)] px-4 py-3 text-[0.6875rem] leading-relaxed text-ink-muted">
          Presence is not proof of live capability. Eligibility, channel policy, quote and payout status remain provider-authoritative.
        </p>
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">USD-to-USD bank payout capability</div>
        <dl className="divide-y divide-[var(--line)] px-4 text-[0.8125rem]">
          {[
            ["Customer USD-to-USD payout", "UNAVAILABLE"],
            ["Noah Global Payout model", "Crypto-to-fiat sell; funded from Noah digital-currency balance"],
            ["Discovered US channels", "BankFedwire, BankAch (requires CryptoCurrency=USDC_TEST)"],
            ["Noah USD fiat balance account", "Not exposed by GET /balances; only digital currencies"],
            ["Missing authorization", "A USD-funded payout/account model is not documented for this account"],
          ].map(([key, value]) => (
            <div key={key} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-ink-muted">{key}</dt>
              <dd className="break-all font-mono text-[0.625rem] text-ink-2">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="border-t border-[var(--line)] px-4 py-3 text-[0.6875rem] leading-relaxed text-ink-muted">
          Do not enable the crypto-funded sell route as a USD ledger payout. That would debit USD while settling through a different
          provider asset and misrepresent the financial model.
        </p>
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Fiat accounts ({active.length})</div>
        {active.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[72rem] text-left text-[0.8125rem]">
              <thead className="border-b border-[var(--line)] text-ink-muted">
                <tr>{["Created", "Customer", "Country", "Currency", "Rail", "Account", "Status", "Provider id"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {active.map(({ account, email, name, country }) => (
                  <tr key={account.id} className="align-top">
                    <td className="p-3 text-ink-muted">{account.createdAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                    <td className="p-3"><div className="font-medium text-ink-2">{name}</div><div className="text-[0.6875rem] text-ink-muted">{email}</div></td>
                    <td className="p-3">{country}</td>
                    <td className="p-3 font-mono text-[0.6875rem]">{account.currency}</td>
                    <td className="p-3 text-[0.75rem]">{account.rail}</td>
                    <td className="max-w-[14rem] break-all p-3 font-mono text-[0.625rem]">{account.accountNumber}</td>
                    <td className="p-3"><span className="tag">{account.status}</span></td>
                    <td className="max-w-[12rem] break-all p-3 font-mono text-[0.5625rem] text-ink-muted">{account.noahVirtualAccountId ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="p-4 text-[0.8125rem] text-ink-muted">No Noah fiat account is stored.</p>}
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Fiat transactions ({fiatTx.length})</div>
        {fiatTx.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[72rem] text-left text-[0.8125rem]">
              <thead className="border-b border-[var(--line)] text-ink-muted">
                <tr>{["Created", "Customer", "Kind", "Asset", "Amount", "Status", "Provider ref"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {fiatTx.map(({ tx, email }) => (
                  <tr key={tx.id} className="align-top">
                    <td className="p-3 text-ink-muted">{tx.createdAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                    <td className="p-3 text-[0.75rem]">{email}</td>
                    <td className="p-3">{tx.kind}</td>
                    <td className="p-3 font-mono text-[0.6875rem]">{tx.asset}</td>
                    <td className="p-3 font-mono text-[0.6875rem]">{tx.amount}</td>
                    <td className="p-3 font-mono text-[0.625rem] uppercase">{tx.status}</td>
                    <td className="max-w-[16rem] break-all p-3 font-mono text-[0.5625rem] text-ink-muted">{tx.noahRef ?? String((tx.meta as Record<string, unknown>)?.providerRef ?? "—")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="p-4 text-[0.8125rem] text-ink-muted">No Noah fiat transaction is stored.</p>}
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Fiat payouts ({payouts.length})</div>
        {payouts.length ? (
          <ul className="divide-y divide-[var(--line)]">
            {payouts.map(({ tx, email }) => (
              <li key={tx.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div>
                  <div className="text-[0.8125rem] font-medium text-ink-2">{email} · {tx.title}</div>
                  <div className="font-mono text-[0.5625rem] uppercase tracking-[0.06em] text-ink-muted">
                    {tx.createdAt.toISOString().slice(0, 16).replace("T", " ")} · {String((tx.meta as Record<string, unknown>)?.phase ?? "—")}
                  </div>
                </div>
                <div className="text-right font-mono text-[0.6875rem]">
                  <div>{tx.amount} {tx.asset}</div>
                  <div className="uppercase text-ink-muted">{tx.status}</div>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="p-4 text-[0.8125rem] text-ink-muted">No fiat payout is stored.</p>}
      </section>

      <div className="mt-6 flex flex-wrap gap-3">
        <AdminAction label="Reconcile customers" path="/api/admin/noah/reconcile" body={{}} />
        <Link href="/admin/noah/webhooks" className="link-underline text-[0.75rem] font-medium text-ink-2">Webhook events</Link>
        <Link href="/admin/circle" className="link-underline text-[0.75rem] font-medium text-ink-2">Circle operations</Link>
        <Link href="/admin/ledger" className="link-underline text-[0.75rem] font-medium text-ink-2">Ledger</Link>
      </div>
    </div>
  );
}
