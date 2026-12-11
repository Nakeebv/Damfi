# Ledger integration

## Principle

Circle is the provider source of truth for on-chain execution and provider balances. The DamFi double-entry ledger remains the
source of truth for customer balances. Provider balances are never copied into the ledger as customer funds.

## Accounts used

| Account code | Type | Meaning |
| --- | --- | --- |
| `customer:{userId}:{asset}:available` | liability | Customer spendable balance |
| `customer:{userId}:{asset}:reserved` | liability | Funds reserved for a pending withdrawal |
| `system:circle-clearing:{asset}` | asset | Provider-held USDC corresponding to credited deposits / settled withdrawals |
| `system:fee-revenue:{asset}` | revenue | DamFi withdrawal fees |
| `system:circle-mint-cash:{currency}` | asset | Business fiat cash at Circle Mint, used only after allocation |
| `system:suspense:{asset}` | asset | Unallocated exception funds (no automatic customer credit) |

## Journals

### Confirmed deposit

```
Dr system:circle-clearing:USDC        amount
Cr customer:{user}:USDC:available     amount
idempotency: circle:deposit:{circleTransactionId}
```

### Withdrawal reservation

```
Dr customer:{user}:USDC:available     amount + fee
Cr customer:{user}:USDC:reserved      amount + fee
idempotency: circle:withdraw:reserve:{withdrawalId}
```

### Withdrawal settlement (Circle COMPLETE)

```
Dr customer:{user}:USDC:reserved      amount + fee
Cr system:circle-clearing:USDC        amount
Cr system:fee-revenue:USDC            fee
idempotency: circle:withdraw:settle:{withdrawalId}
```

### Withdrawal release (failure/cancel)

```
Dr customer:{user}:USDC:reserved      amount + fee
Cr customer:{user}:USDC:available     amount + fee
idempotency: circle:withdraw:release:{withdrawalId}
```

### Mint business receipt allocated to a customer

```
Dr system:circle-mint-cash:{currency} amount
Cr customer:{user}:{currency}:available amount
idempotency: circle:mint:allocation:{depositId}
```

This runs only through an explicit admin allocation with a reason, never automatically.

## Arithmetic

- Amounts are parsed with `src/lib/decimal.ts` into 18-decimal scaled integers.
- No financial value uses floating point.
- USDC/EURC use 6 decimals; the ledger column is `numeric(30,8)`. A value finer than 8 decimals is rejected, not rounded.
- Fees use `applyPercent` with round-up, then min/max clamping and a principal cap.
- `postJournal` checks that debits equal credits per currency before writing.

## Balance projection

`balances` is updated in the same database transaction as the journal:

- deposit: `credit(available)`
- withdrawal request: `debit(available)` for principal + fee
- withdrawal release: `credit(available)` for principal + fee
- settlement: no balance change (funds already left available)

The conditional `debit` uses `amount >= value` so concurrent requests cannot overdraw.

## Traceability

- `transactions.circle_ref` uniquely references a Circle transaction for deposits and withdrawals.
- `transactions.idempotency_key` is unique for customer-created operations.
- `circle_transactions.transaction_id` links provider evidence to the ledger transaction.
- Journal metadata records the provider, provider reference, user, asset and amounts.
- Admin audits record approval/execution/reconciliation actions.

## Invariants verified

- Every journal balances per currency (application check + database trigger).
- Journal entries are append-only; corrections use reversal journals.
- A provider transaction cannot be credited twice.
- A withdrawal cannot settle and release at the same time; status is checked inside the transaction.
- Customer liabilities are separate from provider clearing assets.
