# Provider ownership — Noah fiat, Circle crypto, DamFi ledger

**Status:** implemented; live provider operations remain credential/approval gated.

## Ownership

| Domain | Provider | DamFi owns |
| --- | --- | --- |
| USD/EUR virtual accounts, fiat receiving, fiat payouts, fiat FX, hosted KYC | **Noah** | Eligibility policy, customer mapping, ledger posting, fees, review and reconciliation |
| Blockchain wallets, USDC addresses, USDC balances, crypto transfers, Circle webhooks | **Circle** | Wallet ownership mapping, idempotency, ledger posting, review, reconciliation |
| Balances, journals, reservations, transaction history, pricing, customer experience | **DamFi** | Authoritative double-entry ledger and orchestration |

Noah does **not** provide blockchain wallets. Circle does **not** provide customer USD account numbers or EUR IBANs.
Circle Mint is a business-level institutional product, not a customer virtual-account provider.

## Noah configuration

`src/lib/noah/config.ts` validates, without a network request:

- `NOAH_ENV`, matching `apikey_sandbox_` / `apikey_prod_` key prefixes;
- `NOAH_BASE_URL` host and `/v1` path;
- `NOAH_SIGNING_PRIVATE_KEY` PEM (required with a production key);
- `NOAH_WEBHOOK_PUBLIC_KEY` PEM, with published sandbox/production fallback;
- `NOAH_SETTLEMENT_ADDRESS`, `NOAH_DEPOSIT_NETWORK`, `DAMFI_DEPOSIT_FEE_PCT`.

**Important:** `NOAH_SETTLEMENT_ADDRESS` is a **platform-controlled destination for the fiat→crypto on-ramp**
(`POST /workflows/bank-deposit-to-onchain-address`), not a customer USD bank-balance settlement account. The repository
must not present a deposit made through that workflow as a customer USD ledger balance. The local placeholder is rejected, and `NOAH_CUSTOMER_FIAT_ACCOUNTS_CONFIRMED` remains false until Noah confirms a
customer fiat-balance product.
See [sandbox-activation-report.md](./sandbox-activation-report.md).

A missing key leaves fiat disabled; it does not break Circle startup. The current local key is a sandbox key with a signing
key absent, and the local `NOAH_SETTLEMENT_ADDRESS` is a repository placeholder that the route rejects rather than sending
to Noah. No live Noah request was made in this task.

## Noah routes restored

| Route | Purpose |
| --- | --- |
| `GET/POST /api/receive/accounts` | Read owned fiat accounts; request the real Noah virtual-account workflow |
| `GET /api/kyc`, `POST /api/kyc` | Provider customer status and hosted onboarding where configured |
| `POST /api/webhooks/noah` | SHA-384 signature verification, event idempotency, fiat deposit/payout processing |
| `GET /api/payouts/countries`, `/channels`, `/form` | Provider-discovered payout routes and forms |
| `POST /api/payouts/prepare` | Fixed-rate quote/session preparation |
| `POST /api/payouts` | Reserve, submit and settle/release through the shared ledger — **capability disabled** until a verified fiat-source payout product exists |

No account number, routing number, quote, rate or payout status is generated locally. Legacy rows are retained and shown
with their provider/status; they are not reissued.

## Circle routes

The Circle wallet dashboard remains at `GET/POST /api/circle/wallet` and `/api/webhooks/circle`. Wallet creation and
withdrawal submission are locked until `CIRCLE_READONLY_VERIFICATION_PASSED=true` and `CIRCLE_WALLETS_ENABLED=true`.

## Ledger rules

- Both providers post through `src/lib/double-entry.ts` and the existing journal/entry tables.
- A provider acceptance is not settlement.
- Inbound fiat/crypto credits only after the authoritative provider state satisfies DamFi's rule.
- Outbound payouts/withdrawals reserve before submission and release only on confirmed terminal failure.
- Ambiguous/timeout outcomes remain reserved and are reconciled, never auto-refunded by guesswork.
- `transactions.provider` and the provider reference (`noah_ref`, `circle_ref`, `circle_transactions`) preserve provenance.

## Unavailable capabilities

- EUR virtual accounts remain subject to Noah channel policy (Nigeria EUR restriction is encoded as a policy, not retried).
- NGN payouts depend on Noah's live channel response; a previous NGN prepare error remains a provider limitation.
- Circle USDC mutations remain locked pending key rotation and read-only verification.
- EURC and other crypto assets remain disabled.
- Fiat-to-crypto / crypto-to-fiat conversion has no verified execution bridge and is shown unavailable.
- No cross-provider settlement bridge exists between Noah fiat and Circle USDC.

## Admin

`/admin/noah` shows provider presence, fiat accounts, fiat transactions, payout states, quote/workflow counts and provider
references. `/admin/circle/wallets` shows Circle mappings and creation attempts. Neither page calls a provider or exposes
secrets.
