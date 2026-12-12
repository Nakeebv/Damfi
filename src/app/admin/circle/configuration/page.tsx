import Link from "next/link";
import { requireAdmin } from "@/lib/admin-access";
import { publicCircleConfig } from "@/lib/circle/config";
import { CIRCLE_ASSETS, circleNetworks } from "@/lib/circle/catalog";
import { getCircleReadiness } from "@/lib/circle/readiness-server";
import { LEDGER_DECIMAL_SCALE } from "@/lib/decimal";
import { getReviewPolicy } from "@/lib/circle/review-policy";

export const dynamic = "force-dynamic";

const YES_NO = (value: boolean) => (value ? "Yes" : "No");

export default async function CircleConfigurationPage() {
  await requireAdmin();
  const config = publicCircleConfig();
  const readiness = await getCircleReadiness();
  const reviewPolicy = getReviewPolicy();
  const missingRequirements = [...new Set(
    readiness.capabilities.flatMap((entry) => [...entry.missing, ...entry.approvalDependencies]),
  )];

  return (
    <div className="max-w-[86rem]">
      <div className="eyebrow">Circle operations</div>
      <h1 className="mt-3 type-h1">Configuration</h1>
      <p className="mt-3 max-w-[54rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Presence and dependency view of the deployment configuration. Credential values are never rendered. This page reads
        local configuration only and does not contact Circle.
      </p>

      <section className="mt-8 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Environment and activation</div>
        <dl className="divide-y divide-[var(--line)] px-4 text-[0.8125rem]">
          {[
            ["Configuration version", `v${config.schemaVersion}`],
            ["Circle environment", config.environmentLabel],
            ["Circle API base", config.wallets.baseUrl],
            ["Production activation", config.activationEnabled ? "Enabled" : "Disabled"],
            ["External probes", config.externalProbesEnabled ? "Enabled" : "Disabled"],
            ["Emergency stop", config.emergencyDisabled ? "ON" : "Off"],
            ["Webhook endpoint", config.webhook.endpoint ?? "Not configured"],
            ["Webhook verification", config.webhook.verification],
          ].map(([key, value]) => (
            <div key={key} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-ink-muted">{key}</dt>
              <dd className="break-all font-mono text-[0.6875rem] text-ink-2">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Withdrawal review policy</div>
        <dl className="divide-y divide-[var(--line)] px-4 text-[0.8125rem]">
          {[
            ["Automatic approval", reviewPolicy.autoApprove ? "Enabled" : "Disabled"],
            ["Automatic review threshold", `${reviewPolicy.thresholdUsd} USD`],
            ["Force review", reviewPolicy.forceReview ? "Enabled" : "Disabled"],
            ["Manual-review networks", reviewPolicy.reviewNetworks.join(", ") || "None"],
            ["Manual-review countries", reviewPolicy.reviewCountries.join(", ") || "None"],
          ].map(([key, value]) => (
            <div key={key} className="flex items-center justify-between gap-4 py-2.5"><dt className="text-ink-muted">{key}</dt><dd className="font-mono text-[0.6875rem] text-ink-2">{value}</dd></div>
          ))}
        </dl>
      </section>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <section className="border border-[var(--line)] bg-[var(--surface)]">
          <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Circle Wallets</div>
          <dl className="divide-y divide-[var(--line)] px-4 text-[0.8125rem]">
            {[
              ["Operator enabled", YES_NO(config.wallets.enabled)],
              ["Withdrawals", YES_NO(config.wallets.withdrawalsEnabled)],
              ["API key present", YES_NO(config.wallets.apiKeyConfigured)],
              ["Entity secret present", YES_NO(config.wallets.entitySecretConfigured)],
              ["Wallet set configured", YES_NO(config.wallets.walletSetConfigured)],
              ["Account approval recorded", YES_NO(config.wallets.accountApproved)],
              ["Read-only sandbox verified", YES_NO(config.wallets.readonlyVerificationPassed)],
              ["Wallet mutations", config.wallets.readonlyVerificationPassed && config.wallets.enabled ? "Unlocked" : "Locked"],
              ["Gas Station acknowledged", YES_NO(config.wallets.gasStationEnabled)],
              ["Treasury wallets registered", String(readiness.database.treasuryWallets)],
            ].map(([key, value]) => (
              <div key={key} className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-ink-muted">{key}</dt>
                <dd className="font-mono text-[0.6875rem] text-ink-2">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="border border-[var(--line)] bg-[var(--surface)]">
          <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Circle Mint and CPN</div>
          <dl className="divide-y divide-[var(--line)] px-4 text-[0.8125rem]">
            {[
              ["Mint enabled", YES_NO(config.mint.enabled)],
              ["Mint API key present", YES_NO(config.mint.configured)],
              ["Mint approval recorded", YES_NO(config.mint.accountApproved)],
              ["Redemptions", YES_NO(config.mint.redemptionsEnabled)],
              ["Mint API base", config.mint.baseUrl],
              ["CPN approval recorded", YES_NO(config.cpn.accountApproved)],
              ["CPN integration", "Not implemented"],
              ["CPN corridors", config.cpn.corridors.length ? config.cpn.corridors.join(", ") : "None configured"],
            ].map(([key, value]) => (
              <div key={key} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                <dt className="text-ink-muted">{key}</dt>
                <dd className="font-mono text-[0.6875rem] text-ink-2">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Missing configuration and requirements</div>
        {missingRequirements.length ? (
          <ul className="divide-y divide-[var(--line)]">
            {missingRequirements.map((requirement) => (
              <li key={requirement} className="px-4 py-2.5 text-[0.75rem] leading-relaxed text-ink-muted">{requirement}</li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-3 text-[0.8125rem] text-positive">No missing local requirement detected.</p>
        )}
        {readiness.blockers.length ? (
          <div className="border-t border-[var(--line)] px-4 py-3">
            <div className="text-[0.75rem] font-semibold text-ink-2">Activation blockers</div>
            <ul className="mt-2 space-y-1">
              {readiness.blockers.map((blocker) => (
                <li key={blocker} className="text-[0.75rem] leading-relaxed text-ink-muted">{blocker}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {readiness.warnings.length ? (
          <div className="border-t border-[var(--line)] px-4 py-3">
            <div className="text-[0.75rem] font-semibold text-ink-2">Warnings</div>
            <ul className="mt-2 space-y-1">
              {readiness.warnings.map((warning) => (
                <li key={warning} className="text-[0.75rem] leading-relaxed text-ink-muted">{warning}</li>
              ))}
            </ul>
          </div>
        ) : null}
        <p className="border-t border-[var(--line)] px-4 py-3 text-[0.6875rem] leading-relaxed text-ink-muted">
          See the <Link href="/docs" className="link-underline">engineering docs</Link> and
          <span className="font-mono"> docs/circle/configuration-reference.md</span> for the full variable reference.
        </p>
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Supported assets and networks</div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[58rem] text-left text-[0.8125rem]">
            <thead className="border-b border-[var(--line)] text-ink-muted">
              <tr>{["Asset", "Decimals", "Ledger scale", "Compatible", "Networks", "Status"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {Object.values(CIRCLE_ASSETS).map((asset) => (
                <tr key={asset.code}>
                  <td className="p-3 font-medium text-ink-2">{asset.code}</td>
                  <td className="p-3 font-mono text-[0.6875rem]">{asset.decimals}</td>
                  <td className="p-3 font-mono text-[0.6875rem]">{LEDGER_DECIMAL_SCALE}</td>
                  <td className="p-3">{asset.ledgerCompatible ? "Yes" : "No"}</td>
                  <td className="p-3 text-[0.75rem] text-ink-muted">{asset.networks.join(", ")}</td>
                  <td className="p-3 font-mono text-[0.625rem]">{asset.enabled ? "ENABLED" : "DISCOVERED · DISABLED"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="border-t border-[var(--line)] px-4 py-3">
          <div className="text-[0.75rem] font-semibold text-ink-2">Network catalog</div>
          <ul className="mt-2 grid gap-1 text-[0.75rem] text-ink-muted sm:grid-cols-2 lg:grid-cols-3">
            {circleNetworks().map((network) => (
              <li key={network.id} className="font-mono text-[0.6875rem]">
                {network.label} · {network.blockchain[config.environment]} · {network.addressKind.toUpperCase()}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Operational safeguards</div>
        <dl className="divide-y divide-[var(--line)] px-4 text-[0.8125rem]">
          {[
            ["Request timeout", `${config.operational.requestTimeoutMs} ms`],
            ["GET retry attempts", String(config.operational.getRetryAttempts)],
            ["Reconciliation interval", `${config.operational.reconciliationIntervalMinutes} minutes`],
            ["Cron secret present", YES_NO(config.operational.cronSecretConfigured)],
            ["Credentials rotated at", config.operational.credentialsRotatedAt ?? "Not recorded"],
            ["Database schema ready", YES_NO(readiness.database.schemaReady)],
            ["Required tables missing", readiness.database.missingTables.join(", ") || "None"],
          ].map(([key, value]) => (
            <div key={key} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-ink-muted">{key}</dt>
              <dd className="font-mono text-[0.6875rem] text-ink-2">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
