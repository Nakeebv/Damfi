# Testing

**Verified:** 2026-12-11. No test contacts Circle. All Circle transport is injected or absent.

## Commands

| Layer | Command | Requires |
| --- | --- | --- |
| Typecheck | `npm run typecheck` | Node |
| Lint | `npm run lint` | Node |
| Build | `npm run build` | Node |
| Unit | `npm run test:unit` | Node |
| Integration | `TEST_DATABASE_URL=…/damfi_circle_test npm run test:integration` | Isolated PostgreSQL database |
| Readiness/config/precision | `npm run verify:readiness` | Node |
| Integrity guard | `npm run verify:integrity:guard` | Node |
| Safe integrity | `DAMFI_INTEGRITY_TEST=1 npm run verify:integrity` | Local PostgreSQL + built app |
| Environment contract | `npm run verify:env` | Node |
| Ledger invariants | `npm run verify:ledger` | App database (read-only checks plus a rolled-back rejection test) |
| Lifecycle / precision | `npm run verify:lifecycle`, `npm run verify:precision` | App database, rolled back |
| Security HTTP | `DAMFI_* VERIFY_BASE_URL=… npm run verify:security` | Running app |
| E2E | `npm run test:e2e` | Built app, Playwright |
| Admin readiness E2E | `PLAYWRIGHT_BASE_URL=… npx playwright test tests/admin-circle.spec.ts` | Allowlisted admin account |

## Unit coverage

- `decimal.test.ts` — exact arithmetic, 6/8-decimal boundaries, percentage rounding.
- `circle-catalog.test.ts` — chain codes, token ids per environment, network resolution, address/amount validation.
- `circle-client.test.ts` — bearer header, request id, GET retry bound, POST no-retry, error mapping.
- `entity-secret.test.ts` — validates 64-hex/32-byte format, delegates fresh ciphertexts to the official SDK seam, and refuses a test provider in production.
- `circle-webhook.test.ts` — valid signature, tamper, wrong key, cached key, v2 envelope.
- `circle-config.test.ts` — missing config, production activation/approval gates, Mint approval, environment mismatch,
  operational bounds, emergency/CPN metadata, secret redaction.
- `circle-precision.test.ts` — 0/6/8 accepted, 9/18 rejected, no truncation, USDC is exactly representable.
- `circle-readiness.test.ts` — incomplete, fully configured, missing tables, production safeguards, emergency stop,
  and a no-network assertion.
- `integrity-guard.test.ts` — the safe integrity command refuses shared DBs, production, non-loopback hosts and
  production-looking names.

## Integration coverage

`tests/integration/circle-ledger.test.ts` uses a disposable database and mocked Circle transport:

- exactly-once COMPLETE inbound credit;
- wrong-destination deposit ignored;
- reserve → submit → settle with exact fee accounting;
- definitive rejection releases the reservation;
- wallet ownership rejection;
- all journals balanced.

It is skipped when `TEST_DATABASE_URL` is absent.

## Safe integrity verification

The old script deleted balances and transactions for shared test users. It has been replaced.

`DAMFI_INTEGRITY_TEST=1 npm run verify:integrity`:

1. refuses without the explicit flag, in production, on non-loopback hosts or with a production-looking database name;
2. creates `damfi_integrity_test_<timestamp>` on the local PostgreSQL server;
3. applies migrations to that disposable database;
4. starts a temporary app instance on port 4399 with Circle credentials explicitly cleared;
5. runs signup, zero-balance, gated-route, webhook, overdraft and internal-transfer checks;
6. verifies journal balance and transaction linkage;
7. stops the app, closes its test client, drops the disposable database.

It never deletes rows from the application database. The shared `damfi` database was compared before/after
(users 3, balances 2, transactions 11) with no change.

## What is mocked vs real

| Claim | Evidence |
| --- | --- |
| REST request/auth/retry shape | Mocked transport |
| Entity-secret ciphertext | Official SDK integration; test-only provider seam; no ciphertext generated in this phase |
| Webhook signature | Real EC P-256 sign/verify |
| Deposit/withdrawal accounting | Real PostgreSQL, mocked Circle |
| Readiness/no external calls | Pure evaluation + guard test |
| Admin readiness pages | Playwright: 9 tests across desktop and mobile |
| Customer wallet dashboard | Playwright: locked creation, no fake address, copy-address fixture |
| Wallet creation attempts | Integration: idempotent success, provider failure, verification gate |
| Pending deposit | Integration: CONFIRMED does not credit; COMPLETE credits once |
| Noah configuration | Unit: environment/key prefix, disabled startup, redacted projection |
| Noah receiving policy | Unit: Nigeria EUR restriction and USD/EUR policy |
| Noah webhook signature | Unit: SHA-384 raw-body verification and tamper rejection |
| Noah fiat ledger processing | Integration: settled credit, duplicate rejection, failed no-credit, provider customer mapping |
| Noah customer/admin surfaces | Playwright: real USD request state, EUR restriction, admin provider state |
| Live Circle customer | `tests/circle-live.spec.ts` with `CIRCLE_E2E_EMAIL/PASSWORD`; actual sandbox wallet creation, address, copy and QR |
| Provider separation | Unit/integration: Noah config, policy, SHA-384 signature, fiat credit and duplicate rejection |
| Safe integrity cleanup | Isolated DB created/dropped; shared counts unchanged |
| Circle API acceptance | **Not verified** |
| Wallet/address/webhook/Mint/CPN | **Not verified** |

No live Circle request, webhook subscription or fund movement was performed.
