# Withdrawal lifecycle

## States

`awaiting_approval` → `approved` → `submitting` → `submitted` → `completed`
                   ↘ `cancelled` (customer/reviewer)
`submitted` / `submission_uncertain` → `failed` or `cancelled` (terminal provider state)

A Circle API submission is **never** a completed withdrawal.

## Customer flow

1. Select USDC, network, destination and amount.
2. `POST /api/circle/withdrawals/quote` computes the exact DamFi fee and total from the active `crypto_withdrawal` pricing rule.
3. Review shows amount, fee, total, destination and the network-fee note.
4. `POST /api/circle/withdrawals` with an `Idempotency-Key`:
   - validates asset, network, address format, amount precision and limits;
   - selects the treasury wallet for the chain, or the customer's wallet;
   - checks the provider USDC balance covers the amount;
   - checks the customer's ledger balance by attempting a conditional debit;
   - posts `available → reserved` for principal + fee;
   - inserts `withdrawal_requests` with status `awaiting_approval`;
   - inserts a signed `transactions` row with `provider = 'circle'`.
5. Response says the request is reserved and awaiting review. It does not say the withdrawal is sent.

## Admin approval and execution

- `POST /api/admin/circle/withdrawals/{id}` with `action: approve` records the reviewer and timestamp.
- `action: reject` requires a reason, releases the reservation, credits the balance back and marks the request cancelled/failed.
- `action: execute` re-checks status, calls
  `POST /v1/w3s/developer/transactions/transfer` with:
  - `walletId` (DamFi-selected source)
  - `tokenId` for the chain
  - `destinationAddress`
  - `amounts: ["10.000000"]` (whole token units, six decimals)
  - `idempotencyKey = withdrawal id` (UUID)
  - `refId = withdrawal id`
  - a fresh entity-secret ciphertext
- Success stores the Circle transaction id and keeps the reservation. An unknown outcome marks `submission_uncertain` and keeps
  the reservation. A definitive 4xx releases it and marks the request failed.

## Terminal handling

| Circle state | Effect |
| --- | --- |
| `COMPLETE` | `reserved → circle-clearing` for principal; fee → fee revenue; request and transaction completed |
| `FAILED` / `DENIED` | `reserved → available`; request failed; balance projection credited |
| `CANCELLED` | same release; request cancelled |
| `INITIATED`…`SENT`, `CONFIRMED` | record state; keep reservation; no settlement |

All postings use journal idempotency keys derived from the withdrawal id, so webhook retries and reconciliation cannot double
post.

## Fee accounting

- The fee is computed with exact decimal arithmetic from the active pricing rule (percentage, flat, min/max, clamped to the
  principal).
- The full debit (principal + fee) is reserved at request time.
- At settlement, the principal is credited to `system:circle-clearing:USDC` and the fee to `system:fee-revenue:USDC`.
- On release, the full amount returns to the customer's available balance.
- Circle's network fee is not deducted from the customer's amount. Gas Station (or treasury native gas) funds it; this is
  stated in the review and is not represented as a customer charge.

## Failure recovery

| Case | Behaviour |
| --- | --- |
| Duplicate request | Unique `idempotency_key` scoped by user returns the original request |
| Provider balance insufficient | 409 `provider_liquidity`; no reservation and no provider call |
| Insufficient ledger balance | Conditional debit fails before the request is created |
| Provider 4xx on execute | Definitive rejection; release and mark failed |
| Provider timeout/5xx | Reservation preserved; `submission_uncertain`; reconciliation reads status |
| Webhook arrives before the DB commit | No matching withdrawal is found; event is stored, and reconciliation applies the state |
| Cancel requested after submission | Customer route refuses. Admin cancellation is provider-dependent; the reservation is only released on a terminal provider state |

## Fraud and abuse controls

- Authentication, KYC-verified status, same-origin check and per-user rate limits.
- Address format validation plus Circle validation.
- Admin approval is enforced on the server, not only in the UI.
- Idempotency, reservation and provider-balance checks.
- Every admin transition writes an `admin_audit_logs` row.
- No customer can read or act on another customer's request (`user_id` filter).
