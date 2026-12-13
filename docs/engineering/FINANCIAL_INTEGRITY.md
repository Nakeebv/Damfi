# Financial integrity

## Source of truth

Customer balances come from posted customer liability ledger accounts:

```
available = customer:<user>:<asset>:available credits - debits
reserved  = customer:<user>:<asset>:reserved credits - debits
ledger    = available + reserved
```

`src/lib/customer-balances.ts` is the single calculation used by customer APIs. Provider custody balances are shown separately and are never added to customer balances.

## Invariants

- Every journal balances per currency.
- Deposits credit once after authoritative provider evidence.
- Withdrawals reserve before submission, settle once on completion, release once on definitive failure, and remain reserved when uncertain.
- Statement opening + posted credits - posted debits = closing.
- Running balances are derived from ordered posted journal entries.
- Multi-currency values are never summed without a verified conversion.

## Reconciliation

Discrepancies are recorded and reviewed; reconciliation never silently edits customer balances. Corrections require explicit balanced journals and audit records.
