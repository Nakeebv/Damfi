# Security

## Secret handling

- Circle credentials are read only by server modules. No `CIRCLE_*` value is exposed through `NEXT_PUBLIC_*`.
- Entity secret and API key are never logged. Error logs include product, request id, method, path, status and latency only.
- The entity-secret ciphertext is generated per mutation and never stored.
- The recovery file is not handled by the application; operators store it offline.
- `.env*` files are gitignored; `.env.example` contains names only.
- The test transport override refuses to install in production.

## Authentication and authorization

- Session cookie: 32 random bytes, stored as SHA-256, HttpOnly, SameSite=Lax, Secure behind HTTPS, 30 days.
- Every customer query is scoped by the session user id. Circle wallet ids from the client are never trusted.
- `getOwnedWallet` filters by owner and purpose; a mismatch is a 404.
- Admin routes use an email allowlist and return 404 for non-admins. Approval/execution is enforced in the API, not in the UI.
- State-changing customer routes enforce same-origin and rate limits.
- Withdrawals require a KYC-verified customer. The check fails closed.

## Webhooks

- Signature is verified over raw bytes before parsing.
- The public key is fetched by `X-Circle-Key-Id` and cached; no hardcoded key.
- Missing headers, invalid signatures and unsupported versions are rejected before any database write.
- The event id is the dedupe key; a duplicate is a no-op.
- Provider payloads are treated as untrusted. Amounts, token, destination and state come from an authoritative API read.
- Wallet ownership is resolved from DamFi's table, never from a payload customer id.
- A processing failure is stored and retried; it does not partially post.

## Financial safeguards

- Exact decimal arithmetic; no float in financial paths.
- Balanced journals enforced before write and by a database trigger.
- Conditional debits prevent overdraft under concurrency.
- Unique provider references and journal idempotency keys prevent double posting.
- Withdrawals reserve before submission and release only on a definitive terminal failure.
- Provider balance is checked before a withdrawal reservation.
- Provider reconciliation detects shortfalls but never auto-credits.

## Provider/environment isolation

- `CIRCLE_ENV` selects credentials and chain/token ids.
- Key prefix must match the environment; mismatches stop startup.
- Mint has a separate key and host; it is not silently substituted with the Wallets key.
- No fallback between testnet and mainnet.
- Database rows store the environment.

## Known residual risks

1. **Custodial entity secret.** Compromise allows wallet operations. Mitigation: secret manager, restricted access, rotation,
   offline recovery file, audit.
2. **Treasury concentration.** Customer deposits sit in per-customer wallets; internal transfers can fragment provider
   liquidity. Operators must fund/rebalance treasury wallets and reconciliation reports shortfalls.
3. **No live verification.** The integration is tested against a mock; a real Circle account may expose contract differences.
4. **Operational KYC.** Without a hosted KYC provider, verification is manual and could be inconsistently applied.
5. **Gas.** EVM withdrawals need Gas Station or native gas. A USDC-only wallet without either cannot broadcast.
6. **No durable job queue.** Webhook processing is synchronous; a volume spike can hit request timeouts. Circle retries, but a
   queue is required before scale.


## Pre-API readiness safeguards (2026-12-11)

- Configuration is centralized and typed; invalid or contradictory values fail startup.
- Production Wallets require both `CIRCLE_ACTIVATION_ENABLED` and `CIRCLE_WALLETS_ACCOUNT_APPROVED`.
- Mint cannot be enabled without `CIRCLE_MINT_ACCOUNT_APPROVED`.
- `CIRCLE_EXTERNAL_PROBES_ENABLED` requires activation and is off by default; the admin health route returns 409 unless it
  is enabled.
- `CIRCLE_EMERGENCY_DISABLED` stops new Circle operations while preserving webhook receipt.
- Readiness is pure/local and tested to make no network request.
- The old integrity script that deleted user financial rows was replaced with a disposable-database script behind explicit
  guards.
- Precision is checked against `numeric(30,8)`; an incompatible token is disabled, never rounded.
