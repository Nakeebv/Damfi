# Deposit lifecycle

## Customer flow

1. Customer opens Receive and selects USDC plus a network.
2. `POST /api/circle/wallet` authenticates the session, checks the capability and read-only verification gate, then creates the wallet if needed.
3. The service returns the customer's Circle wallet address for that chain, creating the wallet if needed.
4. The UI shows the network, chain code and address. It warns that only USDC on that network is accepted.

## Provider event

Circle sends a v2 `transactions.inbound` notification for `CONFIRMED` and, later, `COMPLETE`. Delivery is at-least-once and
unordered; `CONFIRMED` can be omitted or arrive after `COMPLETE`.

## Processing sequence

```
POST /api/webhooks/circle
  1. rate limit by source
  2. require X-Circle-Signature and X-Circle-Key-Id
  3. fetch/cache Circle's public key by key id
  4. verify ECDSA-SHA256 over the RAW body
  5. parse the v2 envelope; reject non-v2
  6. insert circle_webhook_events(notification_id) — duplicate is a no-op
  7. GET /v1/w3s/transactions/{id} — authoritative evidence
  8. resolve wallet by circle_wallet_id from DamFi's own table
  9. validate type, token, destination, amount, state
 10. at COMPLETE only: post journal + credit + transaction row in one DB transaction
 11. mark event processed
```

## Validations before credit

| Check | Rule |
| --- | --- |
| Provider evidence | Refetch the transaction from Circle; never credit from webhook fields alone |
| Wallet ownership | `circle_wallets.circle_wallet_id` must resolve; treasury wallets are not credited to customers |
| Type | `transactionType === "INBOUND"` |
| Network | The blockchain maps to a configured Circle network for the active environment |
| Token | `tokenId` equals the USDC token id for that chain and environment |
| Destination | Matches the recorded wallet address (case-insensitive for EVM, exact for Solana) |
| Amount | Exactly one amount, positive, at most 6 decimals |
| State | `COMPLETE`. `CONFIRMED` and other states are recorded but never credited |
| Duplicate | Unique `circle_transactions.circle_transaction_id` + locked provider row + unique journal idempotency key |

## Ledger posting

```
Dr system:circle-clearing:USDC        amount
Cr customer:{userId}:USDC:available   amount
```

Journal reference and idempotency key: `circle:deposit:{circleTransactionId}`.
The `transactions` row is `kind = 'deposit'`, `provider = 'circle'`, `circle_ref = {circleTransactionId}`, status `completed`.

## Edge cases

| Case | Behaviour |
| --- | --- |
| Webhook before the wallet row exists | Event is marked failed; retry after the wallet mapping exists |
| Duplicate delivery | Same `notification_id` returns 200 without reprocessing |
| Out-of-order CONFIRMED after COMPLETE | COMPLETE already credited; later lower state is a no-op |
| Wrong token / wrong network | Ignored; event stored for audit; no credit |
| Treasury wallet deposit | Recorded as provider evidence only; no customer credit |
| Delayed webhook | Reconciliation re-reads `CONFIRMED`/`SENT` transactions and credits when COMPLETE |
| Circle API read fails | Event marked failed; Circle retry or admin retry; no credit |
| Provider reorg / failed after complete | Not automatically reversed; an operator must review and use a documented reversal |

## What this prevents

- Crediting an attacker-supplied amount or destination from an unverified webhook.
- Crediting a transaction to the wrong customer based on a payload field.
- Double crediting a retried event.
- Crediting a merely broadcast (`CONFIRMED`) deposit.
