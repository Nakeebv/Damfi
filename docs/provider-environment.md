# Provider Environments and Sandbox Testing

DamFi integrates with the [Noah Business API](https://docs.noah.com) for receiving accounts, hosted KYC, bank /
mobile-money payouts and on-chain withdrawals. This document describes how the application selects and isolates the
provider environment, how to configure the **sandbox** safely, and what has actually been verified.

> This is an engineering document. Sandbox is a testing environment and is never presented as part of the product.

## 1. Status at this commit

| Item | Status |
| --- | --- |
| Environment selection, isolation and startup validation | **PASS** — `npm run verify:env` (14 checks) |
| Sandbox host / key format / signing / webhook contract matched to official docs | **PASS** — see §2 |
| Sandbox live read calls (auth, balances, countries, customers, virtual accounts, transactions, error envelope) | **PASS** — actual sandbox requests, 2026-12-05; see §6A |
| Application boots with the sandbox key and unlocks provider capabilities | **PASS** — `/api/wallet` reports receiving/payouts/KYC/withdrawal enabled; no write was performed |
| Sandbox business switched to Standard hosted-onboarding model | **PASS** — HTTP 204 from `POST /sandbox/verification-model` |
| Hosted KYC session creation, audit persistence and 24h expiry | **PASS** — HTTP 200, `pending`, fingerprint/expiry stored; see [sandbox execution report](sandbox-e2e-report.md) |
| Hosted KYC completion (Sumsub identity) | **BLOCKED** — requires an authorized human/test procedure; no bypass attempted |
| Sandbox financial writes (account, deposit, payout, withdrawal) | **BLOCKED** — downstream of verified KYC; no ledger or provider financial resource created |
| Webhook signature verification, dedup and ledger credit | **PASS** — local cryptographic test, `npm run verify:webhooks` |
| Provider-triggered sandbox webhook (real signature) | **UNVERIFIED** — needs a public webhook URL and a provider event |
| Sandbox write flows (customer creation, KYC session, deposit, payout, withdrawal) | **NOT EXECUTED** — would create persistent sandbox records; not run as part of a key check |
| Production credentials / endpoints used from development | **Impossible by validation** — see §3 |

No provider response is manufactured anywhere in this repository. When a credential is missing, the operation is
unavailable and the UI says so.

## 2. Verified provider contract

Checked against the official documentation on 2026-12-04:

- Base URLs — `https://api.sandbox.noah.com/v1` (sandbox) and `https://api.noah.com/v1` (production):
  [NOAH Business API](https://docs.noah.com/api-reference/noah-business-api#base-urls).
- API key format `<type>_<env>_<key>` (`apikey_sandbox_…` / `apikey_prod_…`):
  [API Keys](https://docs.noah.com/api-concepts/authentication/api#key-format).
- Authentication headers `X-Api-Key` and `Api-Signature`; signing mandatory in production and conditional in sandbox:
  [Authentication](https://docs.noah.com/api-concepts/authentication/configuration#headers),
  [Request Signing](https://docs.noah.com/api-concepts/authentication/signing).
- `Api-Signature` JWT claims: `aud=https://api.noah.com`, `iat`, `exp` (within 15 minutes), `method`, `path`,
  optional `queryParams`, optional hex SHA-256 `bodyHash`; ES384 preferred, ES256 accepted:
  [JWT claims](https://docs.noah.com/api-concepts/authentication/signing#jwt-claims).
- Webhooks: ECDSA/SHA-384 over the raw body, base64 in `Webhook-Signature`, verified with Noah's environment public
  key: [Webhook configuration](https://docs.noah.com/api-concepts/webhooks/configuration#secure-your-endpoint).
  The published sandbox and production keys are embedded in `src/app/api/webhooks/noah/route.ts`.
- Sandbox currencies carry the `_TEST` suffix (`USDC_TEST`, `EURC_TEST`, `BTC_TEST`, `ETH_TEST_SEPOLIA`):
  [Sandbox testnet currencies](https://docs.noah.com/api-concepts/testnet-currencies).
- Endpoints used by DamFi are present in the current API reference: `/balances`, `/customers/{id}`,
  `/onboarding/{id}`, `/workflows/bank-deposit-to-onchain-address`, `/channels/sell/countries`,
  `/channels/sell`, `/channels/{id}/form`, `/transactions/sell/prepare`, `/transactions/sell`,
  `/transactions/withdraw`.

## 3. Environment model

Configuration is resolved once, server-side, by `src/lib/env.ts` and validated when the Node server starts
(`src/instrumentation.ts`). Invalid configuration fails closed.

- `NOAH_ENV` is required in production and may be `sandbox` or `production` only.
- The API key prefix must match the selected environment. A production key in sandbox (or the reverse) stops startup.
- `NOAH_BASE_URL` is optional but, if present, must be HTTPS, must be the `/v1` root, must have no credentials, and
  must be the documented host for the selected environment.
- No request data, header, cookie or client component can select an environment or a base URL.
- There is no fallback from production to sandbox, or sandbox to production. Missing configuration disables provider
  operations instead of silently switching.
- Webhook verification uses the public key for the configured environment (or the documented override
  `NOAH_WEBHOOK_PUBLIC_KEY`).

## 4. Variables

Set these in the deployment secret store, or in `.env.local` for local work. Never commit real values. Do not put any
of them in `NEXT_PUBLIC_*` or client components.

| Variable | Sandbox | Production | Purpose |
| --- | --- | --- | --- |
| `NOAH_ENV` | `sandbox` | `production` | Server-controlled environment selection |
| `NOAH_API_KEY` | `apikey_sandbox_…` | `apikey_prod_…` | `X-Api-Key`, validated against `NOAH_ENV` |
| `NOAH_SIGNING_PRIVATE_KEY` | Optional | Required | ES384/ES256 PEM for `Api-Signature` |
| `NOAH_WEBHOOK_PUBLIC_KEY` | Optional | Optional | Override of Noah's published webhook public key |
| `NOAH_BASE_URL` | Optional | Optional | Must equal the documented host for the environment |
| `NOAH_SETTLEMENT_ADDRESS` | Required for receiving | Required for receiving | Destination for converted deposits |
| `NOAH_DEPOSIT_NETWORK` | `Base` | `Base` | Settlement network; testnet mapped automatically |
| `DAMFI_DEPOSIT_FEE_PCT` | Optional | Optional | Business margin, 0–100 |

Templates: [`.env.example`](../.env.example) and [`.env.local.example`](../.env.local.example).

## 5. Sandbox setup

1. Register at <https://business.sandbox.noah.com> (self-serve per
   [Quick Start](https://docs.noah.com/getting-started/quick-start#1-register-for-sandbox-access)).
2. Create a sandbox API key in **Configuration → API → API Keys**. Sandbox keys start with `apikey_sandbox_`.
   A signing public key is optional in sandbox, so the first test can be unsigned.
3. Generate an ES384 key pair if you want to test signing from day one:
   `openssl ecparam -name secp384r1 -genkey -noout | openssl pkcs8 -topk8 -nocrypt`.
4. Set `NOAH_ENV=sandbox`, `NOAH_API_KEY`, and optionally `NOAH_SIGNING_PRIVATE_KEY` in `.env.local`.
5. Run `npm run verify:env` (offline validation) and `npm run verify:sandbox` (actual read-only sandbox
   calls: authentication, balances, payout countries, customers, virtual accounts, transactions and the error contract).
6. Register a webhook subscription in the sandbox dashboard:
   `https://YOUR_PUBLIC_HOST/api/webhooks/noah`, events `Customer`, `FiatDeposit`, `Transaction`.
   The deployment must have `NOAH_ENV=sandbox` so the sandbox public key is used.
7. Sandbox deposits can be simulated with Noah's documented
   `POST /sandbox/fiat-deposit/simulate` endpoint from a developer tool. DamFi deliberately does not expose a
   simulation endpoint in the customer application.

## 6. Sandbox read-only verification (actual run, 2026-12-05)

A sandbox key was supplied locally (never committed) and `npm run verify:sandbox` performed real requests against
`https://api.sandbox.noah.com/v1`. The key is unsigned; signing is optional in sandbox when the key has no signing
public key.

| Check | Actual response |
| --- | --- |
| Authentication + `GET /balances?PageSize=1` | HTTP 200 — 0 balance items, no PageToken |
| `GET /channels/sell/countries` | HTTP 200 — 250 country entries |
| `GET /customers?PageSize=1` | HTTP 200 — 0 items |
| `GET /virtual-accounts?PageSize=1` | HTTP 200 — 1 item |
| `GET /transactions?PageSize=1&SortDirection=DESC` | HTTP 200 — 0 items |
| `GET /customers/{unknown}` error contract | HTTP 404 — `Type: ResourceNotFound`, `Detail: not found` |

Additional read-only probes (not part of the script): `GET /channels/sell?CryptoCurrency=USDC_TEST&Country=NG&FiatCurrency=NGN`
returned HTTP 200 with one `BankLocal` channel, `GET /channels/{id}?CryptoCurrency=USDC_TEST` returned HTTP 200,
and `GET /channels/{id}/form` returned a `FormSchema` with three properties. The application was then started with the
key: `/api/wallet` reported `receiving/payouts/cryptoWithdrawals/kyc = true`, conversion/bills false, and the test
customer remained at zero.

No customer, deposit, payout, withdrawal, KYC session or quote was created during the read-only pass. A later,
explicitly authorized write pass created a Standard-model hosted KYC session for the designated test customer and
stopped at the Sumsub identity step; see [sandbox-e2e-report.md](sandbox-e2e-report.md).

## 7. What can be verified without provider credentials

- **Configuration**: `npm run verify:env` covers sandbox and production acceptance, key/environment mismatch,
  missing signing key in production, host mismatch, invalid webhook key, invalid emails and missing database URL.
- **Webhook cryptography and ledger**: `npm run verify:webhooks` starts the production build with a generated ES384
  key pair through the documented webhook public-key override and signs raw bodies exactly as Noah documents. It
  verifies unsigned/tampered rejection, a settled deposit crediting the ledger, replay deduplication, contradiction
  safety and a Customer event updating verification state. This proves the verification and ledger path, not that a
  provider event was received.
- **Gated operations**: `npm run verify:integrity` proves provider-backed operations stay unavailable when no key is
  configured, and that the internal ledger transfer remains atomic and customer-scoped.

## 8. What remains unverified

- Sandbox **writes**: customer creation, hosted KYC session, virtual-account issuance, payout prepare/sell and on-chain
  withdrawal. These create persistent sandbox records and were deliberately not executed during a read-only key check.
- A real provider-signed webhook and its retry behaviour. This needs a publicly reachable webhook URL and a provider
  event (or the documented sandbox deposit simulation).
- Provider latency/timeout and uncertain-outcome reconciliation in adverse network conditions. The client uses a
  25-second request timeout and never marks an uncertain outcome as settled; a pending row is only completed by a
  signed webhook.
- Request signing against sandbox. This key has no signing public key, so unsigned requests were verified. If a signing
  public key is attached to the key, `NOAH_SIGNING_PRIVATE_KEY` becomes mandatory for sandbox too.

Read-only integration is verified; write flows and provider webhooks must still be exercised before production is
enabled.

## 9. Crypto custody and deposit addresses

DamFi does not create or custody blockchain wallets, and Noah's documented Business API exposes **no endpoint that
issues a customer deposit address**. Crypto balances are ledger entries:

- crypto enters the ledger when a fiat virtual-account deposit is converted to the configured asset
  (`POST /workflows/bank-deposit-to-onchain-address`), or via an internal transfer;
- on-chain **withdrawals** send to a destination address supplied by the customer
  (`POST /transactions/withdraw`);
- the app therefore has no "create wallet address" action. The Receive screen covers USD/EUR bank details and the
  DamFi tag, not a chain address.

Supporting direct crypto deposits would require a separate wallet/deposit-address provider or a Noah capability that
is not part of the documented API. That is a product decision, not a missing button in the current integration.
