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

Circle is the provider source of truth for wallet addresses, on-chain balances, transaction state and webhooks. The DamFi
ledger is the source of truth for what a customer owns. The two are reconciled; one is never substituted for the other.

## Modules

| Module | Responsibility |
| --- | --- |
| `src/lib/circle/config.ts` | Environment selection, credential validation, operator switches, safe public projection |
| `src/lib/circle/client.ts` | REST transport: bearer auth, request id, timeouts, GET-only retry, structured errors |
| `src/lib/circle/entity-secret.ts` | Fetch Circle's RSA public key, encrypt the entity secret with RSA-OAEP SHA-256 per request |
| `src/lib/circle/catalog.ts` | Supported networks, chain codes, USDC token IDs, address and amount validation |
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

- No customer fiat virtual accounts (Circle Wallets does not provide them; Mint's virtual account is business-level).
- No customer conversion (Circle Mint FX is a business treasury product).
- No CPN payout route until participation is approved.
- No CCTP product.
- No second provider integration.
