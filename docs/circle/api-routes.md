# API routes

All routes are server-rendered Next.js route handlers. Authenticated responses are `Cache-Control: private, no-store`.

## Customer

| Method | Route | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/api/circle/wallet` | session | Owned wallets, addresses, deposit routes, deposits, withdrawals, capability flags |
| POST | `/api/circle/wallet` | session + origin + verification gate | Create/return the customer's wallet and address for one network |
| POST | `/api/circle/withdrawals/quote` | session | Exact fee, total, min/max, chain code |
| POST | `/api/circle/withdrawals` | session + KYC + origin + `Idempotency-Key` | Reserve funds and queue a request |
| GET | `/api/circle/withdrawals` | session | Present in the wallet aggregate; dedicated list is not exposed |
| POST | `/api/circle/withdrawals/[id]/cancel` | session + origin | Cancel before provider submission |
| GET | `/api/circle/transactions/[id]` | session | Status for an owned withdrawal or deposit |

## Noah fiat

| Method | Route | Auth | Purpose |
| --- | --- | --- | --- |
| GET/POST | `/api/receive/accounts` | session (+ origin for POST) | Read owned fiat accounts; request a real Noah USD/EUR virtual account |
| GET/POST | `/api/kyc` | session (+ origin for POST) | Provider status and hosted onboarding where HTTPS/provider policy allow |
| GET | `/api/payouts/countries`, `/channels`, `/form` | session | Provider-discovered payout destinations and recipient schema |
| POST | `/api/payouts/prepare` | session + KYC + origin | Persist a provider quote/session |
| POST | `/api/payouts` | session + KYC + origin + `Idempotency-Key` | Reserve, submit and settle/release a fiat payout |
| POST | `/api/webhooks/noah` | Noah SHA-384 signature | Idempotent fiat deposit/payout processing |

## Webhooks and jobs

| Method | Route | Auth | Purpose |
| --- | --- | --- | --- |
| POST/HEAD | `/api/webhooks/circle` | Circle signature | Verify, persist and process v2 notifications |
| POST/GET | `/api/cron/circle-reconcile` | `Authorization: Bearer CRON_SECRET` | Scheduled reconciliation |

## Admin

Admin routes require an email in `DAMFI_ADMIN_EMAILS` (or `DAMFI_INTERNAL_EMAILS`) and return 404 for non-admins.

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/admin/circle/overview` | Counts, config, capability state and local readiness |
| GET | `/api/admin/circle/readiness` | Local readiness report; no Circle call |
| GET | `/api/admin/circle/withdrawals` | Approval/execution queue |
| POST | `/api/admin/circle/withdrawals/[id]` | `approve`, `reject`, `execute`, `reconcile` |
| GET | `/api/admin/circle/webhooks` | Event states |
| POST | `/api/admin/circle/webhooks/[id]/retry` | Reprocess a failed event |
| GET/POST | `/api/admin/circle/reconciliation` | List exceptions / run a pass |
| GET/POST | `/api/admin/circle/mint` | Mint balances/instructions / sync mirrors |
| POST | `/api/admin/circle/mint/allocate` | Allocate a completed receipt to a customer |
| GET/POST | `/api/admin/circle/treasury` | List/create treasury wallets |
| GET | `/api/admin/circle/health` | Authenticated provider probe; returns 409 unless external probes and activation are explicitly enabled |

## Unchanged or unavailable customer routes

| Method | Route | Behaviour |
| --- | --- | --- |
| GET | `/api/wallet` | Ledger balances, legacy accounts, capabilities |
| GET | `/api/transactions` | Ledger transaction history |
| POST | `/api/transfers/internal` | DamFi-to-DamFi, ledger-only, no Circle call |
| POST | `/api/swap` | 501 unavailable |
| POST | `/api/bills` | 501 unavailable |
| GET | `/api/rates` | Indicative display prices |

## Removed

- `/api/webhooks/noah`, `/api/kyc`, `/api/receive/accounts`, `/api/payouts/*`, `/api/crypto/workflows`,
  `/api/transfers/crypto`. These belonged to the retired provider or were replaced by the Circle withdrawal routes.

## Error contract

| Status | Meaning |
| --- | --- |
| 400 | Invalid input or malformed idempotency key |
| 401 | No session / invalid webhook signature |
| 403 | KYC required / cross-origin write |
| 404 | Not found or not owned (admin routes hide non-admin access) |
| 409 | State conflict, duplicate/liquidity conflict |
| 422 | Provider rejected the request |
| 429 | Rate limited |
| 500 | Processing failure (webhook retries) |
| 502 | Provider error |
| 503 | Capability/credential unavailable |

Provider payloads are logged internally and never returned verbatim to the customer.
