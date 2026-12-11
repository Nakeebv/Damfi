# Activation checklist

**This milestone stops before API and webhook activation.** Unchecked external steps are intentionally not performed.

## Phase A — Local implementation

- [x] Circle capability inventory audited.
- [x] Configuration centralized in `src/lib/circle/config.ts`.
- [x] Missing configuration fails closed; safe unavailable states exist.
- [x] Entity-secret ciphertext delegated to the official Circle SDK; format and test seam verified.
- [x] Webhook ECDSA-SHA256 verification implemented and tested.
- [x] Deposit/withdrawal ledger integration implemented and integration-tested.
- [x] Precision compatibility gate implemented and tested.
- [x] Local readiness service implemented with no external calls.
- [x] Admin configuration/capabilities/security pages implemented.
- [x] Destructive integrity script replaced with a disposable-database script.
- [x] Documentation set completed.
- [x] Existing ledger and historical data preserved.

## Phase B — Local configuration

- [ ] `CIRCLE_ENV` selected.
- [ ] Wallets API key configured in a secret manager.
- [ ] Entity secret configured; recovery file stored offline.
- [ ] `CIRCLE_WALLETS_ENABLED` decision recorded.
- [ ] Webhook public endpoint (HTTPS in production) prepared.
- [ ] `CRON_SECRET` configured.
- [ ] Operational timeout/retry values reviewed.
- [ ] Admin allowlists reviewed.
- [ ] `npm run verify:env` passes.
- [ ] `npm run verify:readiness` reports expected blockers.

## Phase C — Sandbox account ready

- [ ] Circle sandbox account approved for Wallets.
- [ ] Entity secret registered in Circle Console.
- [ ] Recovery file downloaded once and stored offline.
- [ ] Account's enabled chains confirmed; DamFi catalogue subset reviewed.
- [ ] Gas Station eligibility and policy plan confirmed.

## Phase D — Sandbox credentials configured

- [ ] `CIRCLE_ENV=sandbox`.
- [ ] Testnet key configured.
- [ ] Entity secret configured.
- [ ] `CIRCLE_WALLETS_ACCOUNT_APPROVED` reflects reality.
- [ ] `CIRCLE_ACTIVATION_ENABLED=true` only for the controlled sandbox activation window.
- [ ] `CIRCLE_EXTERNAL_PROBES_ENABLED=true` only for that window.

## Phase E — Sandbox API verification (future)

- [ ] Controlled authentication probe.
- [ ] Wallet set created or read.
- [ ] One customer wallet created.
- [ ] Address retrieved and ownership confirmed.
- [ ] Wallet balance read.
- [ ] Address validation check.
- [ ] One small test transfer submitted and terminal state read.
- [ ] Gas Station sponsorship observed (or documented as not enabled).
- [ ] No production or customer funds used.

## Phase F — Webhook registration (future)

- [ ] Public endpoint deployed.
- [ ] `transactions.inbound` and `transactions.outbound` subscription created.
- [ ] HEAD validation succeeds.
- [ ] Signed delivery verified.
- [ ] Duplicate delivery is a no-op.
- [ ] Failed event is visible and retryable.
- [ ] Authoritative transaction re-read before credit.

## Phase G — Live event verification (future)

- [ ] Sandbox deposit observed and credited exactly once.
- [ ] Duplicate and out-of-order events handled.
- [ ] Unsupported token/network ignored safely.
- [ ] Reconciliation detects and resolves the test state.

## Phase H — Controlled deposit (future)

- [ ] Small external testnet USDC deposit.
- [ ] Credit only at COMPLETE.
- [ ] Ledger balanced and traceable.
- [ ] No customer data or production funds.

## Phase I — Controlled withdrawal (future)

- [ ] Reservation created and visible.
- [ ] Admin approval enforced.
- [ ] Circle submission stored.
- [ ] Terminal settlement or release reconciled.
- [ ] Fee accounting verified.

## Phase J — Production approval

- [ ] Written Circle approval for Wallets in target jurisdictions.
- [ ] Mint approval, if applicable.
- [ ] CPN onboarding, if applicable.
- [ ] Compliance/legal sign-off.
- [ ] Risk, treasury and incident ownership assigned.
- [ ] Second reviewer sign-off.

## Phase K — Production credentials

- [ ] Production keys in secret manager.
- [ ] Entity secret and recovery file handled.
- [ ] HTTPS `APP_URL`, `COOKIE_SECURE=true`.
- [ ] `CIRCLE_ACTIVATION_ENABLED=true` only at the approved change window.
- [ ] External probes still off until the controlled probe.

## Phase L — Production activation (future)

- [ ] Database backup verified and migration applied.
- [ ] Readiness shows `AWAITING_EXTERNAL_ACTIVATION` with no local blockers.
- [ ] Controlled production API verification and webhook registration completed.
- [ ] A small, authorized live smoke test completed.
- [ ] Monitoring and rollback tested.
- [ ] Go/no-go review.

**Current position:** Phase A complete; phases B–L not started. API and webhook activation are future phases.
