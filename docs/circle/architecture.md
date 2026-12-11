# Circle architecture

## Boundary

```
Browser
  │  same-origin fetch only, session cookie
  ▼
Next.js route handlers ──► DamFi services ──► Circle REST (server-only)
  │                            │
  │                            ├─ double-entry ledger (source of truth for customer balances)
  │                            └─ circle_* tables (provider evidence and ownership mapping)
  ▼
PostgreSQL
```

Noah is the provider source of truth for fiat virtual accounts, fiat transactions and payout state. Circle is the provider
source of truth for wallet addresses, on-chain balances, transaction state and webhooks. The DamFi ledger is the source of
truth for what a customer owns. Provider state is reconciled into that ledger; no provider balance is treated as a customer
balance.

Provider ownership is documented in [provider-ownership.md](./provider-ownership.md).

## Modules

| Module | Responsibility |
| --- | --- |
| `src/lib/noah/config.ts` | Noah fiat environment, credential presence and safe public projection |
| `src/lib/noah.ts` | Noah Business API client, JWT signing, timeouts and endpoint helpers |
| `src/lib/noah/webhook.ts` | Noah SHA-384 raw-body signature verification |
| `src/lib/receiving.ts` | Country/currency fiat account eligibility policy |
| `src/app/api/receive/accounts/route.ts` | Real Noah USD/EUR virtual-account workflow |
| `src/app/api/payouts/**` | Noah channel discovery, quote preparation and payout execution |
| `src/app/api/webhooks/noah/route.ts` | Noah event idempotency and fiat ledger processing |
| `src/lib/circle/config.ts` | Environment selection, credential validation, operator switches, safe public projection |
| `src/lib/circle/client.ts` | REST transport: bearer auth, request id, timeouts, GET-only retry, structured errors |
| `src/lib/circle/entity-secret.ts` | Validate the Entity Secret and call the official SDK's fresh-ciphertext generator per sensitive request |
| `src/lib/circle/catalog.ts` | Supported networks, chain codes, USDC token IDs, address and amount validation |
| `src/lib/circle/wallet-creation.ts` | Persisted customer wallet creation attempts, idempotency and failure state |
| `src/lib/circle/wallets.ts` | Wallet sets, customer/treasury wallets, balances, ownership lookup |
| `src/lib/circle/transactions.ts` | Transfer submission, transaction retrieval, cancel helper |
| `src/lib/circle/deposits.ts` | Authoritative inbound validation and exactly-once credit |
| `src/lib/circle/withdrawals.ts` | Reservation, approval, submission, terminal settlement/release |
| `src/lib/circle/ledger.ts` | Balanced journals for deposits, reservations, settlements, releases and Mint allocations |
| `src/lib/circle/webhooks.ts` | Signature verification, key cache, v2 envelope parsing |
| `src/lib/circle/webhook-processor.ts` | Event persistence, dispatch, retry and status transitions |
| `src/lib/circle/mint.ts` | Business balances, wire accounts, receipts and redemption helper |
| `src/lib/circle/reconciliation.ts` | Provider status re-read and exception creation |
| `src/lib/circle/capabilities.ts` | Product availability with reasons, used by every route and screen |

There is **one** Circle integration. No second SDK, client, or provider-specific duplicate exists.

## Ownership model

- Developer-controlled wallets (DamFi holds the entity secret).
- One shared wallet set per environment. A wallet set is a scaling boundary, not a customer container.
- One customer wallet per supported blockchain. The wallet's `refId` is the DamFi user UUID; the authoritative mapping is
  `circle_wallets` in PostgreSQL.
- EVM wallets in one wallet set share an address across EVM chains. Solana has its own address.
- Treasury wallets are separate rows (`purpose = 'treasury'`), owned by no customer, and used for withdrawal liquidity when
  registered.
- A webhook never supplies a customer id. The wallet id in the event is resolved to a DamFi row, and that row supplies the
  owner.

## Why developer-controlled

DamFi must execute an approved withdrawal without requiring the customer to sign at that moment, and must be able to rebalance
provider liquidity. User-controlled wallets would require a per-withdrawal customer challenge and cannot be operated by an
admin queue. The cost is custodial responsibility: the entity secret and recovery file are the highest-value secrets in the
system.

## Environments

| Aspect | Sandbox | Production |
| --- | --- | --- |
| Wallets host | `https://api.circle.com` | `https://api.circle.com` |
| Key prefix | `TEST_API_KEY:` | `LIVE_API_KEY:` |
| Chain codes | `BASE-SEPOLIA`, `ETH-SEPOLIA`, `MATIC-AMOY`, `SOL-DEVNET`, `ARB-SEPOLIA`, `OP-SEPOLIA` | `BASE`, `ETH`, `MATIC`, `SOL`, `ARB`, `OP` |
| USDC token ids | testnet ids from Circle's token table | mainnet ids from Circle's token table |
| Mint host | `https://api-sandbox.circle.com` | `https://api.circle.com` |

The chain code and token id are selected from the same environment object. There is no request-level override and no fallback.

## Non-goals

- Customer fiat virtual accounts are provided by **Noah**, not Circle. Circle Mint's account is business-level only; Circle Wallets cannot issue bank accounts.
- No customer conversion (Circle Mint FX is a business treasury product).
- No CPN payout route until participation is approved.
- No CCTP product.
- No second provider integration.

## Readiness and activation states

Readiness is local and does not call Circle. The readiness service separates:

1. **Code implemented** — a module and route exist.
2. **Configuration complete** — required local values are present and consistent.
3. **Credentials present** — key/entity secret/Mint key presence, never their values.
4. **Product enabled by Circle** — an account-level fact, recorded but not proven locally.
5. **Account approved** — recorded through explicit approval flags.
6. **External connection verified** — always `not_attempted` in this milestone.
7. **Operationally ready** — false until external verification and a controlled live test complete.

`evaluateCircleReadiness()` is pure. `getCircleReadiness()` adds local database facts. Neither calls Circle. Admin pages use
the server collector; tests use the pure evaluator.

## Configuration boundary

`src/lib/circle/config.ts` is the only module that reads Circle environment variables. Runtime clients receive timeout and
retry values from it; services receive enablement and environment decisions from it. A product flag is not effective
unless its credentials, account approval and activation gate are satisfied. `publicCircleConfig()` is the only projection
allowed outside the server boundary and contains presence booleans, never secrets.

## Emergency stop

`CIRCLE_EMERGENCY_DISABLED=true` makes new Circle operations unavailable. It does not delete records or stop webhook
receipt, so an in-flight deposit can still be recorded and credited from authoritative evidence. Internal DamFi transfers
remain independent.

## Precision boundary

The ledger is `numeric(30,8)`. `src/lib/decimal.ts` exports the ledger scale and a compatibility predicate. The catalog
marks each token with its precision and compatibility; deposits and withdrawals refuse an incompatible token rather than
rounding or truncating. Customer catalogues expose only compatible assets.
