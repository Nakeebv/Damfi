# DamFi — Comprehensive Noah Integration Report

**Date:** 2026-12-05
**Scope:** documentation-led audit and implementation of USD/EUR accounts, crypto, NGN, sandbox funding and DamFi P2P.
**Environment:** Noah sandbox only, production build, PostgreSQL 18, designated customer tester@damfi.test.
**Verdict:** **PARTIAL**. USD, KYC, sandbox funding and DamFi P2P are verified end to end. EUR is restricted by Noah
country policy. NGN payout discovery works but provider prepare fails. Crypto deposit addresses are not provided by
Noah. Real provider-signed webhooks require a dashboard subscription that is not configured.

No production credential or endpoint was used. No secret, full bank account number, hosted KYC URL or private key is
recorded in this document.

---

## 1. Executive verdict

| Area | Result |
| --- | --- |
| KYC and designated customer | **PASS** — Noah customer verified through hosted sandbox KYC |
| USD virtual account | **PASS** — real Noah account created, persisted, displayed |
| EUR virtual account | **PROVIDER_POLICY_RESTRICTED** — Nigeria residency is not eligible for the EUR/SEPA rail |
| NGN virtual account | **PROVIDER_UNAVAILABLE** — Noah documents no NGN customer virtual-account endpoint |
| NGN payout | **BLOCKED** — channel and form discovery PASS; provider prepare returns HTTP 500 Unexpected |
| Crypto receive | **PROVIDER_UNAVAILABLE** — Noah has no deposit-address creation endpoint |
| Crypto withdrawal | **PARTIAL** — route/UI exist; no crypto ledger balance exists to test a live withdrawal |
| Crypto-to-fiat automated payout | **NOT_IMPLEMENTED** — documented workflow not wired |
| Sandbox funding USD 8,750.35 | **PASS** — exact ledger credit, auditable, idempotent |
| DamFi P2P | **PASS** — atomic, idempotent, concurrency-tested ledger transfer |
| Frontend integration | **PARTIAL** — USD, P2P, funding, EUR restriction, NGN payout form implemented; crypto/NGN execution blocked |
| Provider webhooks | **BLOCKED** — no dashboard subscription; no genuine Noah-signed event received |

---

## 2. Noah documentation reviewed

- Compliance models: Standard vs RegulatedReliance; hosted onboarding and customer eligibility.
- USD and EUR virtual accounts: bank-deposit-to-onchain-address workflow.
- Supported fiat countries and virtual-account rail eligibility.
- Sandbox verification model, testnet currencies and networks.
- Sandbox fiat-deposit simulation.
- Channels, customer-specific eligibility, dynamic form schemas, prepare and create sell transaction.
- Withdrawal transaction, GrossAmount semantics, Travel Rule, idempotency/nonce.
- Onchain-deposit-to-payment-method workflow (customer source address, not address creation).
- Webhook configuration, signature verification, event types, lifecycle, idempotence and error envelope.
- API reference/OpenAPI: no webhook-subscription API; no NGN virtual-account API; no deposit-address API.

---

## 3. Existing implementation audit

**Works:** authentication, ledger debit/credit, conditional debit, capability gates, USD virtual accounts, KYC route,
webhook signature/dedup code, internal transfer route/UI, transaction activity, Forest Ledger UI.

**Partially implemented:** EUR creation had no country-aware guard; crypto withdrawal had no fundable crypto balance;
NGN payout relied entirely on the provider and had no default to the customer's home country; internal transfer had no
idempotency; the ledger is single-entry signed rows, not a double-entry journal.

**Broken or missing:** EUR provider-policy handling, NGN prepare handling, crypto deposit addresses, crypto-to-fiat
automated payout, real provider webhook subscription, dedicated sandbox funding operation, P2P retry protection.

**Changed in this milestone:** idempotency column/index, idempotent P2P route and UI key, sandbox funding script,
EUR policy helper and UI, USD/EUR receiving policies in the wallet API, NGN default country/currency, sandbox funding
labels in activity.

---

## 4. USD account regression result — PASS

Existing USD account preserved:

- DamFi virtual account: d8087486-1f22-418e-9155-82a083c1bfdb
- Rail: BankAch, bank LEAD BANK, holder ADANNA IKUMAWOYI, account ending 3289
- Provider VirtualAccountID and PaymentMethodID persisted; details survive app restart and logout
- Displayed in Receive with copy actions; provider mapping intact
- No duplicate account created on retry; GET returned the existing account

---

## 5. EUR account result — PROVIDER_POLICY_RESTRICTED

Attempt against the USD-issued customer (Nigeria residence) returned:

    [provider] 403 no allowed channels for currency and payment method type

No IBAN was created, no ledger changed and no retry loop was left enabled. The provider response matches Noah's
documented country/rail eligibility model: Nigeria is not eligible for the EUR/SEPA virtual-account rail.

Implementation: server-side receiving policy refuses EUR for NG before calling Noah; the wallet API exposes per-currency
policy; Receive and Balances show "Unavailable" with a country reason and no create action. EUR is still allowed to be
attempted for other countries, where the provider remains authoritative.

---

## 6. NGN virtual account availability — PROVIDER_UNAVAILABLE

Noah's current documented API exposes USD and EUR virtual-account workflows. No NGN customer virtual-account endpoint
exists. No NGN account number, bank or credentials were fabricated, and no NGN account UI is offered.

---

## 7. NGN payout availability — BLOCKED

Actual customer-specific discovery for the verified customer:

- GET /channels/sell/countries: HTTP 200, NG present; NG currencies NGN and USD
- GET /channels/sell?Country=NG&FiatCurrency=NGN&CryptoCurrency=USDC_TEST&CustomerID=...: HTTP 200, one channel
- Channel: BankLocal, NGN, rate ~1351.9, fee 0.2%, min 1487.7 NGN
- GET /channels/{id}/form: HTTP 200; required BankDetails.AccountNumber, Bank enum, PaymentPurpose; optional Reference
- Frontend now defaults the payout form to the customer's home country NG and NGN, renders the actual bank list and form
- POST /transactions/sell/prepare for 5000 and 2000 NGN returned HTTP 500 with provider envelope
  {Type:"Unexpected", Detail:"unexpected error while processing your request"} on two attempts

No money moved and no ledger debit occurred. This is a provider-side execution failure, not an invented restriction.
Status: channel/form discovery PASS; payout creation BLOCKED on provider 500.

---

## 8. Supported crypto assets and networks — PARTIAL

DamFi's ledger currently defines USD, EUR, USDC, BTC and ETH. Noah documents a wider production/testnet matrix
including USDC_TEST, EURC_TEST, EURC, PYUSD_TEST, USDG_TEST and testnet networks. DamFi does not synchronize that full
catalogue and should not display assets it cannot receive, fund or withdraw. No decorative or unsupported asset/network
options were added. Full catalogue synchronization is a production gap.

---

## 9. Crypto receiving — PROVIDER_UNAVAILABLE

Noah's documented onchain-deposit-to-payment-method workflow requires a customer-supplied SourceAddress and a payout
destination; it does not create a deposit address. There is no API in the current OpenAPI document that issues a
customer crypto deposit address. DamFi therefore has no legitimate crypto receive address to display. No fake address
or QR was created. A future wallet/deposit-address provider is required for this feature.

---

## 10. Crypto withdrawal — PARTIAL

The existing route and On-chain UI cover asset/network selection, address validation, amount, Travel Rule fields,
conditional ledger debit, pending status and webhook-driven completion. It uses GrossAmount: true so the provider debit
matches the ledger debit. It cannot be live-tested because the designated account has USD only; the authorized sandbox
funding was USD and no crypto balance exists. No withdrawal was attempted without balance.

---

## 11. Crypto-to-fiat automated payout — NOT_IMPLEMENTED

Noah's onchain-deposit-to-payment-method workflow was documented but not wired. It requires a customer source address,
payout channel, prepared form session and deposit-address matching, plus real webhooks. Building it without a funded
crypto balance and a registered webhook would produce unverified code. This remains a production gap.

---

## 12. Sandbox funding USD 8,750.35 — PASS

Controlled script: npm run sandbox:fund -- --confirm

Guards: NOAH_ENV must be sandbox; NODE_ENV production is refused; explicit DAMFI_ALLOW_SANDBOX_FUNDING=true required;
deterministic idempotency key; unique DB constraint; no Noah call; no provider balance modification.

Evidence:

- Transaction: 1960e86a-4b20-4e95-abaf-f7a99d9b86f1
- Kind: funding; title: "Sandbox test funding"
- Amount: USD 8,750.35; status completed
- Source metadata: INTERNAL_SANDBOX_TEST_FUNDING, environment sandbox, testOnly true, operator local-operator, reason recorded
- Idempotency key: sandbox-funding:tester@damfi.test:usd:8750.35:v1
- Balance after posting: 8,750.35 USD
- Re-running with --confirm returned the same transaction and balance, no second credit
- UI: activity shows "Sandbox test funding" with a "Sandbox test" label; detail shows source, reason, operator,
  environment and sandbox-only flag. It is not represented as a Noah deposit, bank transfer or blockchain payment.
- Ledger limitation: current transactions are signed single-entry rows; it is not a balanced double-entry journal. That
  schema gap is documented rather than faked.

---

## 13. DamFi P2P evidence — PASS

Recipient: kelechi@damfi.test (existing test customer; no extra Noah customer created).
Sender: tester@damfi.test.

Actual results:

- Before: sender USD 8,750.35; recipient USD 0.00
- Transfer: USD 1,250.00, id 1e43ea62-0da2-44cf-afa0-72a00c5c3c14, status completed
- Replay with same Idempotency-Key: HTTP 200 duplicate true, same id, no extra debit
- Concurrent transfers: two USD 50.00 transfers, both HTTP 200
- Overdraft USD 999,999: HTTP 400, no balance change
- Self-transfer: HTTP 400, rejected
- Invalid recipient: HTTP 404, rejected
- Final sender balance: USD 7,400.35; recipient balance: USD 1,350.00
- Ledger rows: 7 total for the clean run (1 funding, 3 sender sends, 3 recipient receives)
- Sender idempotency keys persisted on the send rows; recipient rows reference the transfer in metadata
- UI: sender sees the transfers in Activity; recipient transaction rows exist with sender handle and note.

Atomicity: debit and credit and both transaction rows are written in one DB transaction; unique idempotency constraint rolls
back both legs on a retry conflict. A stale-server test initially duplicated one transfer; the test ledger was reset to a
clean state and the final evidence above was produced on the rebuilt server. That reset is a test-fixture cleanup, not a
correction of production data.

---

## 14. Customer-facing routes and UI — PARTIAL

Implemented/verified in the actual app:

- Overview: real USD 7,400.35 balance, verified KYC, USD active, EUR unavailable for country, funding and P2P activity
- Balances: USD account active; EUR unavailable with country reason; real USD details in Receive with copy controls
- Activity: funding labeled "Sandbox test" and distinguished from deposits/transfers; transaction detail shows audit
  metadata; P2P rows show counterparty, amount and status
- Send → DamFi account: idempotency key per review; review, confirmation, recipient result, error handling
- Send → Bank or mobile money: defaults to customer country NG/NGN; loads actual Noah channel, rate, limits and dynamic
  form (account number, bank enum, payment purpose, reference)
- Receive: real USD account only; EUR policy-restricted state; DamFi tag/QR
- Dark and light themes, responsive layouts and accessibility suite unchanged

Not implemented in UI because provider does not support it: crypto receive address; NGN receiving account.

Screenshots: docs/screenshots-sandbox/ (wallet, funding activity, NGN payout form, dark overview). Receive screenshots
were inspected locally but not published because they contain live sandbox account details.

---

## 15. Webhook and reconciliation evidence — BLOCKED

- Local ES384 webhook cryptography, dedup and ledger tests: PASS (npm run verify:webhooks).
- Temporary webhook-only tunnel verified: unsigned request returned HTTP 401 Invalid signature through the tunnel.
- Noah sandbox deposit simulation: POST /sandbox/fiat-deposit/simulate returned HTTP 200 with FiatDepositID
  265f1973-c400-535a-9f35-43aa97a1e4b6 for USD 10.00.
- No webhook event arrived; webhook_events remained 0; balance remained 7,400.35; no deposit ledger row was created.
  This is correct: DamFi did not credit the ledger from the simulation. Noah's fiat-to-crypto workflow would send the
  converted crypto to the configured destination and is not itself a DamFi USD ledger credit.
- Root cause: webhook subscription is dashboard-only; no subscription/registration was available in this environment.
- No genuine Noah-signed webhook was received. Local tests are not evidence of provider delivery.

Required human action: create a webhook in the Noah sandbox dashboard pointing at the temporary DamFi
/api/webhooks/noah URL, subscribe to Customer, FiatDeposit and Transaction, then run the deposit simulation again.

---

## 16. Database migrations

- 0001_dear_amazoness.sql: users.kyc_session_hash/created/expires, unique provider mapping index.
- 0002_numerous_blindfold.sql: transactions.idempotency_key with partial unique index.
- Applied to the local database with drizzle-kit push; migration files exist for fresh databases. The local DB was
  originally created outside Drizzle's migration journal, so drizzle-kit migrate reports no applied entries. This
  journal gap predates this milestone and should be repaired before production migrations.

---

## 17. Test results

| Command | Result |
| --- | --- |
| npm run typecheck | PASS |
| npm run lint | PASS |
| npm run build | PASS |
| npm run test:e2e | PASS — 115/115 Playwright tests |
| npm run verify:webhooks | PASS — local crypto/ledger only |
| Provider KYC | PASS — actual hosted Sumsub sandbox completed by operator |
| Provider USD account | PASS — actual Noah HTTP 200 |
| Provider EUR account | PROVIDER_POLICY_RESTRICTED — actual Noah 403 |
| NGN discovery/form | PASS — actual Noah HTTP 200 |
| NGN prepare | BLOCKED — actual Noah HTTP 500 Unexpected (two attempts) |
| Sandbox deposit simulation | PARTIAL — actual Noah HTTP 200, no webhook/ledger credit |
| Sandbox funding | PASS — exact USD 8,750.35, idempotent |
| P2P | PASS — success, replay, concurrency, overdraft, self, invalid |
| Provider webhook | BLOCKED — no subscription |
| verify:integrity | NOT RUN — its zero-provider assumptions are invalid with sandbox capabilities enabled |

---

## 18. Remaining blockers

1. **Noah webhook subscription:** dashboard-only; without it, deposit, payout and withdrawal reconciliation cannot be
   proven. Human action: register the webhook URL and events.
2. **NGN prepare HTTP 500:** channel discovery and schema work, provider execution fails. Needs Noah support/account
   manager investigation; do not retry indefinitely.
3. **EUR country eligibility:** Nigeria residency is restricted for EUR/SEPA. Needs a customer with an eligible country
   of residence for a successful test.
4. **Crypto receive:** no Noah deposit-address API. Needs a provider/product decision.
5. **Crypto-to-fiat payout:** not implemented; depends on crypto funding, eligibility and webhooks.
6. **Crypto balance:** authorized funding was USD only; no crypto withdrawal can be tested without a crypto balance or
   Noah account-manager testnet allocation.
7. **Double-entry journal:** current ledger is signed single-entry rows. A true balanced journal is a schema migration
   and reconciliation project, not something to simulate.
8. **Migration journal:** local DB is outside drizzle's applied-migration history.

---

## 19. Production-readiness gaps

- Real provider webhook delivery/replay evidence is still missing.
- Crypto custody/receive-address model is undefined.
- Full Noah asset/network catalogue is not synchronized.
- NGN payout provider failure is unresolved.
- P2P has idempotency and atomic debit/credit, but not a double-entry journal or a separate immutable journal table.
- Multi-instance rate limiting and operational monitoring remain unchanged.
- No production deployment was performed.
