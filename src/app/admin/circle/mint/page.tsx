import { requireAdmin } from "@/lib/admin-access";
import { getCircleCapabilities } from "@/lib/circle/capabilities";
import { getCircleConfig } from "@/lib/circle/config";
import { getMintBalances, storedMintBankAccounts, storedMintDeposits } from "@/lib/circle/mint";
import { AllocateReceipt, AdminAction } from "../action-button";

export const dynamic = "force-dynamic";

export default async function CircleMintPage() {
  await requireAdmin();
  const config = getCircleConfig();
  const capabilities = getCircleCapabilities();
  const [accounts, deposits] = await Promise.all([
    storedMintBankAccounts(config.environment),
    storedMintDeposits(config.environment),
  ]);

  let balances: Awaited<ReturnType<typeof getMintBalances>> | null = null;
  let balanceError: string | null = null;
  if (capabilities.mintBalances.available) {
    try {
      balances = await getMintBalances();
    } catch {
      balanceError = "Circle Mint balances could not be read. Check credentials and account status.";
    }
  }

  const unmatched = deposits.filter((deposit) => deposit.allocationStatus === "unmatched");
  const completeUnmatched = unmatched.filter((deposit) => deposit.status === "complete");

  return (
    <div className="max-w-[92rem]">
      <div className="eyebrow">Circle operations</div>
      <h1 className="mt-3 type-h1">Circle Mint</h1>
      <p className="mt-3 max-w-[56rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Circle Mint is a business treasury account. Its balances and funding instructions belong to Damcospace, not to an
        individual customer. A business receipt becomes a customer balance only through an explicit, audited allocation.
      </p>

      {!capabilities.mintBalances.available ? (
        <div className="mt-8 border border-[var(--line)] bg-[var(--surface)] p-5">
          <div className="text-[0.875rem] font-semibold text-ink">Circle Mint is not enabled</div>
          <p className="mt-2 max-w-[48rem] text-[0.8125rem] leading-relaxed text-ink-muted">
            {capabilities.mintBalances.reason} No business balance or funding instruction is shown until a verified Circle Mint
            account and its API credential are configured. Individual customer virtual accounts are not provided by this product.
          </p>
        </div>
      ) : (
        <>
          <section className="mt-8 grid gap-5 lg:grid-cols-2">
            <div className="border border-[var(--line)] bg-[var(--surface)]">
              <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Business balances</div>
              {balanceError ? <p className="p-4 text-[0.8125rem] text-negative">{balanceError}</p> : (
                <div className="p-4">
                  {balances?.available.length ? (
                    <ul className="divide-y divide-[var(--line)]">
                      {balances.available.map((money) => (
                        <li key={money.currency} className="flex items-center justify-between py-2.5">
                          <span className="font-mono text-[0.6875rem] text-ink-2">{money.currency}</span>
                          <span className="font-mono text-[0.8125rem] text-ink">{money.amount}</span>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="text-[0.8125rem] text-ink-muted">No available business balance returned.</p>}
                  {balances?.unsettled.length ? (
                    <p className="mt-3 border-t border-[var(--line)] pt-3 text-[0.75rem] text-ink-muted">
                      Unsettled: {balances.unsettled.map((money) => `${money.amount} ${money.currency}`).join(" · ")}
                    </p>
                  ) : null}
                </div>
              )}
            </div>

            <div className="border border-[var(--line)] bg-[var(--surface)]">
              <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Funding accounts</div>
              {accounts.length ? (
                <ul className="divide-y divide-[var(--line)]">
                  {accounts.map((account) => (
                    <li key={account.id} className="p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[0.6875rem] text-ink-2">{account.description ?? account.circleBankAccountId}</span>
                        <span className="tag">{account.status}</span>
                      </div>
                      <div className="mt-1 font-mono text-[0.625rem] text-ink-muted">
                        {account.type} · {account.currencies.join(", ") || "no currencies"} · ref {account.trackingRef ?? "—"}
                      </div>
                      {account.instructions ? (
                        <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap border border-[var(--line)] bg-[var(--surface-2)] p-2 font-mono text-[0.625rem] text-ink-2">
                          {JSON.stringify(account.instructions, null, 2)}
                        </pre>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="p-4 text-[0.8125rem] leading-relaxed text-ink-muted">
                  No funding account is stored. Sync from Circle to read verified wire instructions; do not invent bank details.
                </p>
              )}
              <div className="border-t border-[var(--line)] p-4">
                <AdminAction
                  label="Sync accounts and receipts"
                  path="/api/admin/circle/mint"
                  body={{}}
                  confirmText="Read Circle Mint accounts and receipts? This only writes local mirrors."
                />
              </div>
            </div>
          </section>

          <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
            <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Unmatched business receipts ({unmatched.length})</div>
            {unmatched.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[76rem] text-left text-[0.8125rem]">
                  <thead className="border-b border-[var(--line)] text-ink-muted">
                    <tr>{["Received", "Amount", "Status", "Sender", "Tracking ref", "External ref", "Allocate"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {unmatched.map((deposit) => (
                      <tr key={deposit.id} className="align-top">
                        <td className="p-3 text-ink-muted">{deposit.createdAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                        <td className="p-3 font-mono text-[0.6875rem]">{deposit.amount} {deposit.currency}</td>
                        <td className="p-3 font-mono text-[0.625rem] uppercase">{deposit.status}</td>
                        <td className="p-3 text-[0.75rem]">{deposit.senderName ?? "—"}</td>
                        <td className="p-3 font-mono text-[0.625rem] text-ink-muted">{deposit.trackingRef ?? "—"}</td>
                        <td className="p-3 font-mono text-[0.625rem] text-ink-muted">{deposit.customerExternalRef ?? "—"}</td>
                        <td className="p-3">
                          {deposit.status === "complete" ? (
                            <AllocateReceipt depositId={deposit.id} />
                          ) : (
                            <span className="text-[0.6875rem] text-ink-muted">Only a completed receipt can be allocated.</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="p-4 text-[0.8125rem] text-ink-muted">No unmatched receipts. Unidentified wires stay here until an operator verifies them.</p>}
          </section>

          {completeUnmatched.length === 0 ? null : (
            <p className="mt-3 text-[0.75rem] leading-relaxed text-ink-muted">
              Allocation posts a balanced ledger journal against Circle Mint cash and credits the chosen customer. It never runs
              automatically and requires a reason that is written to the admin audit log.
            </p>
          )}
        </>
      )}
    </div>
  );
}
