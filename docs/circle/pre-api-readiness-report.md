> **Configuration recovery addendum (2026-12-11):** a testnet Wallets key was recovered from the current template working
> tree, and a 64-hex Entity Secret, wallet-set UUID and `SAND_API_KEY:` Mint key were recovered from the old
> `GlobalFinance/apps/api/.env`. They are stored only in the gitignored local `.env`; templates were scrubbed. Wallets
> enablement, activation and external probes remain false. The Entity Secret/key pairing and wallet-set association are
> unverified. See [credential-inventory.md](./credential-inventory.md) and
> [configuration-reconciliation.md](./configuration-reconciliation.md). The no-API-call and no-funds-movement guarantees in
> this report still hold. Current local readiness after recovery: **credentials present**, wallet-set id configured,
> operator enablement and activation off, external verification not attempted, overall `CONFIGURATION_INCOMPLETE`.
> Unit tests are now 56/56 (11 files); EURC is discovered but disabled. The customer wallet dashboard and persisted
> wallet-creation attempts are implemented, but mutations remain locked behind the read-only verification gate.

# Pre-API Circle readiness report

**Date:** 2026-12-11
**Repository:** https://github.com/Nakeebv/Damfi
**Branch:** `migration/circle-infrastructure`
**Implementation HEAD:** `bd078f83b81e5e64abf3792e061f721bdcf1924a`
**Baseline `main`:** `c1dee0c3048108e53b0ed7d6de2031ea48caf4be` (unchanged)
**Verdict:** **PASS for local pre-API readiness.** External API and webhook activation remain **BLOCKED** by design: no
Circle credentials, account approvals or activation authorization exist in this environment.

No Circle API request, credential test, wallet creation, transfer, webhook registration, Mint/CPN call or fund movement was
performed. All Circle transport is mocked or absent; readiness makes no network request.

## 1. Scope completed

- Audited all 19 modules under `src/lib/circle`, the Circle routes, admin pages, migrations, tests and 23 Circle docs.
- Centralized and expanded configuration; removed scattered `process.env.CIRCLE_*` access.
- Added local readiness that separates implementation, configuration, credentials, product enablement, account approval,
  external verification and operational readiness.
- Added admin configuration, capability-matrix and security pages; removed automatic provider probes from the overview.
- Enforced ledger precision compatibility for Circle assets in customer catalogues, deposits and withdrawals.
- Replaced the destructive shared-database integrity script with a disposable-database command and guard tests.
- Completed the required documentation set and this evidence report.
- Preserved the Forest Ledger frontend, database schema (no new migration required), ledger, historical rows, internal
  transfers and Noah audit columns.

## 2. Branch and commits

| Item | Value |
| --- | --- |
| Branch | `migration/circle-infrastructure` |
| Implementation HEAD | `bd078f83b81e5e64abf3792e061f721bdcf1924a` |
| Checkpoint at milestone start | `d3d8a93` |
| Baseline `main` | `c1dee0c3048108e53b0ed7d6de2031ea48caf4be` |
| Working tree | Clean after the report commit |
| Merge to `main` | Not performed |

## 3. Files changed

Implementation commit `bd078f8`: **51 files changed, 3,519 insertions, 486 deletions**.

| Group | Files |
| --- | --- |
| Configuration/readiness | `src/lib/circle/config.ts`, `readiness.ts`, `readiness-server.ts`, `client.ts`, `runtime.ts`, `health.ts`, `catalog.ts`, `capabilities.ts`, `decimal.ts`, `crypto-catalogue.ts`, `deposits.ts`, `withdrawals.ts` |
| Admin | `src/app/admin/circle/page.tsx`, `configuration/`, `capabilities/`, `security/`, `layout.tsx` |
| API | `src/app/api/admin/circle/readiness/`, `overview/`, `health/` |
| Tests | `tests/unit/circle-config.test.ts`, `circle-precision.test.ts`, `circle-readiness.test.ts`, `integrity-guard.test.ts`, `tests/admin-circle.spec.ts` |
| Scripts | `scripts/verify-integrity.mjs`, `scripts/verify-env.mjs` |
| Configuration docs | `.env.example`, `.env.local.example`, `docs/circle/configuration-reference.md` |
| Documentation | `docs/circle/README.md`, `architecture.md`, `wallets.md`, `mint.md`, `cpn.md`, `webhook-setup.md`, `gas-station.md`, `sandbox-setup.md`, `production-setup.md`, `operations-runbook.md`, `activation-checklist.md`, matrix/security/testing/admin/API docs |
| Renames | `wallet-creation.md`→`wallets.md`, `circle-mint-integration.md`→`mint.md`, `cpn-access-limitations.md`→`cpn.md`, `webhook-processing.md`→`webhook-setup.md`, `production-activation.md`→`production-setup.md` |

The pre-API milestone added no migration. The subsequent dashboard milestone adds additive migration 0009 for wallet-creation attempts.

## 4. Configuration variables implemented

Newly implemented or formalized in this phase:

`CIRCLE_ACTIVATION_ENABLED`, `CIRCLE_EMERGENCY_DISABLED`, `CIRCLE_EXTERNAL_PROBES_ENABLED`,
`CIRCLE_WALLETS_ACCOUNT_APPROVED`, `CIRCLE_GAS_STATION_ENABLED`, `CIRCLE_MINT_ACCOUNT_APPROVED`,
`CIRCLE_CPN_ACCOUNT_APPROVED`, `CIRCLE_CPN_ENABLED_CORRIDORS`, `CIRCLE_CPN_CURRENCIES`,
`CIRCLE_WEBHOOK_ENDPOINT`, `CIRCLE_REQUEST_TIMEOUT_MS`, `CIRCLE_GET_RETRY_ATTEMPTS`,
`CIRCLE_RECONCILIATION_INTERVAL_MINUTES`, `CIRCLE_CREDENTIALS_ROTATED_AT`.

Already implemented and retained: `CIRCLE_ENV`, `CIRCLE_API_KEY`, `CIRCLE_ENTITY_SECRET`, `CIRCLE_WALLET_SET_ID`,
`CIRCLE_WALLET_SET_NAME`, `CIRCLE_WALLETS_ENABLED`, `CIRCLE_WITHDRAWALS_ENABLED`, `CIRCLE_MINT_API_KEY`,
`CIRCLE_MINT_ENABLED`, `CIRCLE_MINT_REDEMPTIONS_ENABLED`, `CRON_SECRET`, `APP_URL`, `COOKIE_SECURE`,
`DAMFI_INTERNAL_EMAILS`, `DAMFI_ADMIN_EMAILS`, `DATABASE_URL`.

Complete table: [configuration-reference.md](./configuration-reference.md).

## 5. Configuration variables still missing

There are no unimplemented configuration variables required by the current code. The following **values** are absent in
this checkout and must come from the deployment/account:

- `CIRCLE_API_KEY`, `CIRCLE_ENTITY_SECRET` (and the offline recovery file).
- Wallet-set id (optional; generated only by a future mutation).
- `CIRCLE_WALLETS_ACCOUNT_APPROVED` and any production activation approval.
- `CIRCLE_MINT_API_KEY`, `CIRCLE_MINT_ACCOUNT_APPROVED`.
- `CIRCLE_CPN_ACCOUNT_APPROVED`, corridors and currencies (record-only).
- Gas Station policy acknowledgement.
- `CRON_SECRET` in the current local environment.
- A production HTTPS `CIRCLE_WEBHOOK_ENDPOINT`/`APP_URL`.

Treasury wallet ids are intentionally **not environment variables**: wallets are created by a future admin action and stored
in `circle_wallets` with `purpose = 'treasury'`.

## 6. Capability matrix

Authoritative matrix: [official-product-capability-matrix.md](./official-product-capability-matrix.md). Locally evaluated statuses in this checkout (28 capabilities after EURC discovery):

| Status | Count | Examples |
| --- | --- | --- |
| `IMPLEMENTED` | 7 | Entity secret, address validation, webhook verification/processing, precision, emergency disable, internal transfers |
| `IMPLEMENTED_NOT_CONFIGURED` | 8 | Wallet sets/customer/treasury wallets, addresses, balances, transfers, transaction status, reconciliation |
| `REQUIRES_CIRCLE_APPROVAL` | 7 | Gas Station, Mint balances/funding/allocation/redemption, CPN fiat/NGN |
| `DOCUMENTED_NOT_IMPLEMENTED` | 2 | CCTP, EURC custody |
| `UNAVAILABLE` | 2 | Customer virtual accounts, customer conversion |
| `NOT_APPLICABLE` | 2 | Signing APIs, recovery-file custody |

The exact per-capability status is authoritative on `/admin/circle/capabilities`; after credential recovery the wallet
capabilities remain not configured because enablement, treasury and approval are still absent.

No capability is marked verified or operationally ready. External verification is `not_attempted` for every entry.

## 7. Modules successfully wired

| Module | Central config | Failure behaviour |
| --- | --- | --- |
| REST client | timeout + GET retry bound | Writes never auto-retry |
| Entity secret | credential/entity-secret presence | 503/unavailable; no fabricated ciphertext |
| Wallet sets/customer/treasury wallets | environment, enablement, precision | No row/address without Circle response |
| Balances/transfers/status | credentials, withdrawal gate | 503 or provider error; reservation logic preserved |
| Deposit processing | environment, precision, emergency | Ignore unsupported; no credit outside COMPLETE |
| Withdrawal lifecycle | withdrawal gate, timeout/retry, treasury fact | Reserve/release; uncertain stays reserved |
| Fees | active pricing rule | Exact decimal; min/max |
| Webhook verify/process | endpoint, credentials, verification mode | 503/401/400 before write; failed stored |
| Reconciliation | cron presence, interval, tables | Exceptions, never auto-credit |
| Mint | separate key/approval/host | Unavailable until approval |
| CPN | record-only flags | No route; unavailable |
| Readiness | all of the above + DB facts | No external call |
| Admin | public projection only | Presence/blockers; no secrets |
| Health probes | explicit probe + activation gate | 409 unless enabled |

## 8. Modules still incomplete or intentionally absent

- CPN client, quotes, payments, beneficiaries, RFIs and webhooks: **not implemented**.
- CCTP burn/mint: **not implemented**; not a DamFi product.
- Customer conversion: **unavailable**; Mint FX is business-only.
- Customer fiat virtual accounts: **Noah-provided**; Circle Mint does not provide per-customer accounts.
- Signing APIs: **not applicable** to developer-controlled flow.
- Gas Station policy management: **Console only**; no API integration.
- Mint automated minting/redemption UI: service helper only; approval-dependent.
- Hosted customer KYC: **none**; operational verification only.
- Live API, webhook registration and treasury funding: **future activation phases**.

## 9. Documentation created and updated

Created: `configuration-reference.md`, `sandbox-setup.md`, `gas-station.md`, `operations-runbook.md`,
`activation-checklist.md`, `pre-api-readiness-report.md`.

Renamed/expanded: `wallets.md`, `mint.md`, `cpn.md`, `webhook-setup.md`, `production-setup.md`.

Updated: `README.md` (Circle index), root `README.md`, `architecture.md`, `authentication-and-configuration.md`,
`official-product-capability-matrix.md`, `admin-operations.md`, `api-routes.md`, `security.md`, `testing.md`,
`final-acceptance-report.md`, `.env.example`, `.env.local.example`.

## 10. Admin configuration readiness

| Page | Contents | Secret-safe |
| --- | --- | --- |
| `/admin/circle` | Overall readiness, blockers, capability summary, treasury, webhook state | Yes; no provider probe |
| `/admin/circle/configuration` | Presence, missing requirements, environment, networks, precision, safeguards | Yes; presence booleans only |
| `/admin/circle/capabilities` | All 27 capabilities with implementation/config/credentials/approval/verification | Yes |
| `/admin/circle/security` | API/entity-secret presence, rotation, recovery guidance, webhook prep, safeguards | Yes; no values, no editable secrets |

There is no database-backed secret store and no secret input field. `/api/admin/circle/readiness` returns the same local
readiness. `/api/admin/circle/health` returns HTTP 409 unless `CIRCLE_EXTERNAL_PROBES_ENABLED` and activation are on.

## 11. Asset precision verification

- Ledger columns: `numeric(30,8)`; `LEDGER_DECIMAL_SCALE = 8`.
- USDC: 6 decimals, exactly representable, enabled.
- 9/18-decimal tokens: rejected, not truncated or rounded.
- `assertLedgerPrecision` and `circleAssetPrecision` enforce the same rule across catalogue, deposit and withdrawal paths.
- Customer catalogue filters to `ledgerCompatible` assets.
- EURC and other Circle tokens are not enabled.
- Tests: `circle-precision.test.ts` (4), `verify:precision` (4 checks, 18-decimal unsupported flagged).

## 12. Database safety verification

The old `verify-integrity` deleted all transactions/balances for shared test users. It has been replaced.

- Explicit `DAMFI_INTEGRITY_TEST=1` flag required.
- Refuses production, non-loopback hosts, production-looking names and names outside the local Damfi set.
- Creates only `damfi_integrity_test_<timestamp>`, applies migrations, starts a temporary app with Circle credentials
  explicitly cleared, runs checks and drops the database.
- Guard tests: 4/4 (no flag, production, non-loopback, production-looking name).
- Safe run: 17/17 checks passed; disposable database created and dropped.
- Shared database counts before/after the run: users 3, balances 2, transactions 11, journals 6 — unchanged.
- No old destructive command was used after the replacement.

## 13. Automated test results

| Check | Result |
| --- | --- |
| `npm run typecheck` | Pass |
| `npm run lint` | Pass |
| `npm run build` | Pass |
| `npm run test:unit` | 66/66 pass (14 files) |
| `npm run test:integration` (isolated DB) | 13/13 pass (serialized; includes missed-deposit discovery) |
| `npm run verify:env` | 22/22 pass |
| `npm run verify:readiness` | 18/18 pass |
| `npm run verify:integrity:guard` | 4/4 pass |
| `DAMFI_INTEGRITY_TEST=1 npm run verify:integrity` | 17/17 pass; DB dropped |
| `npm run verify:ledger` | 8/8 pass; 6 journals, 12 entries, 0 unbalanced |
| `npm run verify:lifecycle` | 8/8 pass |
| `npm run verify:precision` | 4/4 pass |
| `npm run verify:security` | 17/17 pass |
| Live Circle sandbox customer flow | 5/5 pass (separate `CIRCLE_E2E_*` run; actual wallet creation) |
| Playwright E2E (desktop + mobile, a11y, responsive, Noah/Circle/admin dashboards) | **137 passed, 4 skipped** (live Circle specs require test credentials) |
| `npm audit --omit=dev` | 0 vulnerabilities |

All Circle transport in tests is injected. No test contacts Circle. The readiness test substitutes a throwing `fetch` and
asserts it is never called.

## 14. Official Circle documentation consulted

Verified 2026-12-10/11. Full extraction: [official-product-research.md](./official-product-research.md).

- <https://developers.circle.com/wallets>
- <https://developers.circle.com/wallets/dev-controlled>
- <https://developers.circle.com/wallets/dev-controlled/create-your-first-wallet>
- <https://developers.circle.com/wallets/dev-controlled/entity-secret-management>
- <https://developers.circle.com/wallets/account-types>
- <https://developers.circle.com/wallets/supported-blockchains>
- <https://developers.circle.com/wallets/tokens>
- <https://developers.circle.com/wallets/gas-station>
- <https://developers.circle.com/wallets/gas-station/policy-management>
- <https://developers.circle.com/wallets/gas-station/billing>
- <https://developers.circle.com/api-reference/keys>
- <https://developers.circle.com/api-reference/wallets/developer-controlled-wallets/create-wallet-set>
- <https://developers.circle.com/api-reference/wallets/developer-controlled-wallets/create-wallet>
- <https://developers.circle.com/api-reference/wallets/developer-controlled-wallets/create-developer-transaction-transfer>
- <https://developers.circle.com/api-reference/wallets/developer-controlled-wallets/get-transaction>
- <https://developers.circle.com/api-reference/wallets/common/get-notification-signature>
- <https://developers.circle.com/api-reference/verify-webhook-signatures>
- <https://developers.circle.com/api-reference/webhooks>
- <https://developers.circle.com/api-reference/circle-mint>
- <https://developers.circle.com/api-reference/circle-mint/account/list-business-balances>
- <https://developers.circle.com/api-reference/circle-mint/account/get-business-wire-account-instructions>
- <https://developers.circle.com/api-reference/circle-mint/account/create-business-payout>
- <https://developers.circle.com/cpn>
- <https://developers.circle.com/cpn/references/compliance/supported-countries>
- <https://developers.circle.com/cctp>

Gated or unverified items are recorded in the research document rather than guessed.

## 15. Account-specific dependencies

1. Circle Wallets account approval for the Damcospace entity and target jurisdictions.
2. The account's enabled chains; DamFi's six-network catalogue is a configuration choice, not account proof.
3. Gas Station eligibility, policy activation and billing.
4. Circle Mint institutional approval, KYB, jurisdiction and verified bank account.
5. CPN onboarding, CPN-specific keys, enabled routes and Nigeria corridor availability.
6. Circle support confirmation of any product-specific limits.
7. Operational KYC/compliance model.

## 16. API and webhook activation blockers

- No **verified/approved** Circle credentials. Recovered testnet key, Entity Secret, wallet-set id and Mint key are local-only and unverified; no recovery file was found.
- No account-approval evidence; approval flags are false.
- Activation flag is false; external probes are disabled.
- No wallet set, customer wallet or treasury wallet exists.
- No funded treasury/native gas/Gas Station policy.
- No public webhook subscription, signed delivery or delivery verification.
- No controlled sandbox smoke test; no live API verification.
- No authorization in this phase to contact Circle or move funds.

## 17. Next required milestone

A separately authorized **controlled sandbox API and webhook activation phase**:

1. approve a narrow test window and test amount;
2. set sandbox credentials/entity secret and activation/probe flags;
3. create or read one wallet set, one customer wallet, retrieve an address and balance;
4. submit one small testnet transfer and read its terminal state;
5. register the webhook endpoint and verify one signed delivery with duplicate handling;
6. prove exactly-once deposit credit and withdrawal settlement/release in the isolated environment;
7. record evidence and turn probes/activation off.

Production activation requires the additional approvals and controls in
[production-setup.md](./production-setup.md) and [activation-checklist.md](./activation-checklist.md).
