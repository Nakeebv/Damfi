# Circle sandbox live verification

**Date:** 2026-12-11
**Environment:** Circle sandbox only (`CIRCLE_ENV=sandbox`, `https://api.circle.com`)
**SDK:** `@circle-fin/developer-controlled-wallets@10.8.1`
**Database:** local PostgreSQL `127.0.0.1/damfi` (no production data)

## Authentication and read-only checks

The guarded read-only command returned:

- API authentication: **success**.
- Wallet set: **1 accessible**, configured UUID found in the first page; name `GlobyFi Wallet Set`, custody `DEVELOPER`.
- Existing wallets: **3** `ETH-SEPOLIA` wallets, state `LIVE`.
- Token lookup: `USDC` on `BASE-SEPOLIA`, 6 decimals.
- Entity-secret ciphertext: **generated locally**, not sent by the read-only probe.
- Mutations in that probe: **0**.

All six configured USDC token IDs were then retrieved with the SDK: Base, Ethereum, Polygon, Solana, Arbitrum and Optimism
each returned `USDC` / 6 decimals / testnet chain.

## Authorized sandbox mutations

A dedicated local sandbox test customer was created and used. Through the DamFi
`POST /api/circle/wallet` endpoint:

| Network | Circle blockchain | Wallet type | Result |
| --- | --- | --- | --- |
| Base | `BASE-SEPOLIA` | SCA | Created, address persisted |
| Ethereum | `ETH-SEPOLIA` | SCA | Created, address persisted |
| Polygon | `MATIC-AMOY` | SCA | Created, address persisted |
| Solana | `SOL-DEVNET` | EOA | Created, address persisted |
| Arbitrum | `ARB-SEPOLIA` | SCA | Created, address persisted |
| Optimism | `OP-SEPOLIA` | SCA | Created, address persisted |

- Repeating the Base creation returned the **same wallet/address**; no duplicate row.
- The database contains six wallets for that customer and six `succeeded` creation attempts.
- A second, empty customer used the customer UI **Create wallet** button; the Base wallet was created and persisted.
- Wallet creation used a fresh SDK-generated Entity Secret ciphertext. Circle accepted the sensitive request; this is
  authoritative evidence that the recovered Entity Secret is associated with the authenticated entity/account.
- No Entity Secret reset or rotation was performed.

Addresses are intentionally omitted from this report.

## Balance and funding

All six created wallets have **empty token balances**. The Circle testnet faucet was requested once via the official SDK
(`POST /v1/faucet/drips` semantics) for the Base wallet and returned **HTTP 403 Forbidden**. It was not retried.

As a result:

- No deposit can be generated through the API faucet for this account; the public faucet requires human reCAPTCHA.
- No Circle transfer/withdrawal can be submitted without funds.
- Deposit and withdrawal lifecycles remain implemented and locally tested, but **not externally verified**.
- No fake balance, hash or transaction was created.

## Webhooks

A temporary public HTTPS staging tunnel (`ngrok`) exposed the local app and answered `HEAD`/`GET` on
`/api/webhooks/circle`. A Circle sandbox subscription was then created and persisted in
`circle_webhook_subscriptions`:

- Provider subscription created: **HTTP 201**
- Subscription ID: `2d11635c…` (masked)
- Endpoint: the temporary HTTPS staging origin plus `/api/webhooks/circle`
- Provider notification types: `*` (unrestricted); DamFi filters to transaction events
- Enabled: true
- Persisted in `circle_webhook_subscriptions` (migration 0011)
- Actual delivery: `webhooks.test` ignored; transaction inbound/outbound events processed

After registration, Circle delivered a **real `webhooks.test` event** to the endpoint. DamFi persisted it, verified its
signature against the raw body, and marked it `ignored` (it is a test event with no financial transaction). This is actual
provider delivery/signature evidence.

Real `transactions.outbound` and `transactions.inbound` events were delivered for the withdrawal and the destination
wallet. Signature verification succeeded, events were processed, and replay of a processed event was rejected as a
duplicate.

The tunnel is for sandbox verification only, not the permanent production deployment architecture.

## Gas Station

`CIRCLE_GAS_STATION_ENABLED=false`; no policy was created or verified. No gas sponsorship claim is made.

## Customer frontend

With Circle mutations enabled locally:

- Six wallet cards render actual provider addresses, network labels, SCA state and empty provider balances.
- Copy-address works.
- Receive page shows the actual address, network warning and a QR generated from that address.
- No wallet actions were available for withdrawal because `CIRCLE_WITHDRAWALS_ENABLED=false`.
- Historical/empty activity states render with no fabricated transactions.

A live Playwright test (`tests/circle-live.spec.ts`, gated by `CIRCLE_E2E_EMAIL`/`CIRCLE_E2E_PASSWORD`) passed against the
sandbox-created customer, including wallet creation/address display, copy and QR.

## Security finding

The sandbox API key was previously exposed. It was used only for this explicitly authorized sandbox assignment, never
printed, never committed, and never used against production. It should still be rotated for hygiene. The Entity Secret was
not reset or rotated.
