import Link from "next/link";
import { requireAdmin } from "@/lib/admin-access";
import { publicCircleConfig } from "@/lib/circle/config";
import { getCircleReadiness } from "@/lib/circle/readiness-server";

export const dynamic = "force-dynamic";

const STATE = (ok: boolean) => (ok ? "Configured" : "Not configured");

export default async function CircleSecurityPage() {
  await requireAdmin();
  const config = publicCircleConfig();
  const readiness = await getCircleReadiness();

  return (
    <div className="max-w-[82rem]">
      <div className="eyebrow">Circle operations</div>
      <h1 className="mt-3 type-h1">Security and credentials</h1>
      <p className="mt-3 max-w-[54rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Presence-only credential status. Secret values are never read into this page. Credentials must be configured through the
        deployment environment or an approved secret manager; this interface does not store secrets.
      </p>

      <div className="mt-8 grid gap-5 lg:grid-cols-2">
        <section className="border border-[var(--line)] bg-[var(--surface)]">
          <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Credentials</div>
          <dl className="divide-y divide-[var(--line)] px-4 text-[0.8125rem]">
            {[
              ["Wallets API key", STATE(config.wallets.apiKeyConfigured)],
              ["Entity secret", STATE(config.wallets.entitySecretConfigured)],
              ["Mint API key", STATE(config.mint.configured)],
              ["Webhook verification", "Public key fetched at receipt"],
              ["Read-only sandbox verification", config.wallets.readonlyVerificationPassed ? "Passed" : "Not passed"],
              ["Wallet mutations", config.wallets.readonlyVerificationPassed && config.wallets.enabled ? "Unlocked" : "Locked"],
              ["Credential rotation recorded", config.operational.credentialsRotatedAt ?? "No"],
              ["Secret storage", "Deployment environment / secret manager"],
            ].map(([key, value]) => (
              <div key={key} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                <dt className="text-ink-muted">{key}</dt>
                <dd className="font-mono text-[0.6875rem] text-ink-2">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="border border-[var(--line)] bg-[var(--surface)]">
          <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Entity secret recovery</div>
          <div className="space-y-2 p-4 text-[0.8125rem] leading-relaxed text-ink-muted">
            <p>
              Circle issues one recovery file when the entity secret is registered. It is the only reset mechanism and is not
              stored by Circle or DamFi.
            </p>
            <p>
              Store it offline, separately from the entity secret. Losing both makes existing developer-controlled wallets
              unrecoverable.
            </p>
            <p className="text-ink-2">Application code cannot verify possession of the recovery file locally.</p>
          </div>
        </section>
      </div>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Webhook verification preparation</div>
        <dl className="divide-y divide-[var(--line)] px-4 text-[0.8125rem]">
          {[
            ["Endpoint", readiness.webhook.endpoint ?? "Not configured"],
            ["Signature algorithm", "ECDSA-SHA256 over the raw request body"],
            ["Key retrieval", "GET /v2/notifications/publicKey/{X-Circle-Key-Id} at receipt"],
            ["Subscription registered", "No"],
            ["Delivery verified", "No"],
            ["Idempotency key", "notificationId"],
            ["Authoritative transaction re-read", "Required before any credit"],
          ].map(([key, value]) => (
            <div key={key} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-ink-muted">{key}</dt>
              <dd className="break-all font-mono text-[0.6875rem] text-ink-2">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="border-t border-[var(--line)] px-4 py-3 text-[0.6875rem] leading-relaxed text-ink-muted">
          Registration and delivery testing belong to the later controlled webhook activation phase.
          <Link href="/admin/circle/capabilities" className="link-underline ml-1 font-medium text-ink-2">Capability readiness</Link>
        </p>
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Production safeguards</div>
        <ul className="divide-y divide-[var(--line)]">
          {readiness.productionSafeguards.map((safeguard) => (
            <li key={safeguard.id} className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="font-mono text-[0.6875rem] text-ink-2">{safeguard.id}</div>
                <div className="text-[0.75rem] text-ink-muted">{safeguard.detail}</div>
              </div>
              <span className={safeguard.satisfied ? "tag border-positive/30 text-positive" : "tag border-warning/30 text-warning"}>
                {safeguard.satisfied ? "Satisfied" : "Not satisfied"}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)] p-4">
        <div className="text-[0.875rem] font-semibold">Emergency controls</div>
        <p className="mt-2 text-[0.8125rem] leading-relaxed text-ink-muted">
          <span className="font-mono text-[0.75rem]">CIRCLE_EMERGENCY_DISABLED=true</span> stops new Circle operations
          immediately. Webhook receipt continues so existing deposits are not lost, but new deposits, withdrawals, Mint actions
          and treasury creation are refused. The current state is{" "}
          <span className="font-mono text-[0.75rem]">{config.emergencyDisabled ? "ON" : "off"}</span>.
        </p>
      </section>
    </div>
  );
}
