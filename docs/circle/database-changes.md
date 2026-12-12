# Database changes

## Migration

`drizzle/0008_overrated_crystal.sql` is additive. It creates the Circle tables and adds two nullable columns plus a
provenance column. It does not drop or rewrite any financial row.

## New tables

| Table | Purpose | Key constraints |
| --- | --- | --- |
| `circle_wallet_sets` | One wallet set per environment | unique `environment`, unique `circle_wallet_set_id` |
| `circle_wallets` | Customer and treasury wallets | unique `circle_wallet_id`; unique `(user_id, blockchain)` for customers; unique treasury `(blockchain)` |
| `circle_transactions` | Provider transaction evidence | unique `circle_transaction_id`; FK to wallet and optional ledger transaction |
| `withdrawal_requests` | Reservation/approval/execution lifecycle | unique `idempotency_key`; status check; amount+fee=total check |
| `circle_webhook_events` | Verified v2 deliveries and processing state | primary key `notification_id`; status check |
| `circle_mint_bank_accounts` | Business funding account mirror | unique `circle_bank_account_id` |
| `circle_mint_deposits` | Business receipts and allocation state | unique `circle_deposit_id`; allocation check |
| `circle_reconciliation_issues` | Exception queue | status check |

## Modified tables

| Table | Change | Data preservation |
| --- | --- | --- |
| `transactions` | add `provider` (nullable), `circle_ref` (nullable, unique when present) | Existing rows untouched; `noah_ref` retained |
| `virtual_accounts` | add `provider` default `'noah'` | Existing rows become `noah`; no account details changed |
| `users` | no schema change | Legacy `noah_customer_id` retained |
| `journals`, `journal_entries`, `ledger_accounts`, `balances` | no change | Append-only history preserved |

## Backfill

The migration runs:

```sql
UPDATE transactions SET provider = 'noah' WHERE noah_ref IS NOT NULL AND provider IS NULL;
UPDATE virtual_accounts SET provider = 'noah' WHERE provider IS NULL;
```

It does not modify amounts, timestamps, journals or balances.

## Constraints that enforce correctness

- `withdrawal_requests.total = amount + fee`, `amount > 0`, `fee >= 0`.
- `withdrawal_requests.status` in the documented state set.
- `circle_webhook_events.status` in the documented state set.
- `circle_mint_deposits.allocation_status` in `unmatched | allocated | ignored`.
- Unique provider references prevent duplicate financial posting.
- FKs use `ON DELETE RESTRICT` for financial relationships, so a customer or journal cannot be deleted while referenced.

## Verification performed

1. A `pg_dump` backup of the development database was taken and restored into `damfi_migration_verify`; row counts matched for
   all 14 tables.
2. Migration 0008 was applied to the restored database.
3. Row counts before/after were unchanged: users 3, transactions 11, journals 6, journal entries 12, ledger accounts 11,
   virtual accounts 1.
4. The eight new tables existed and `drizzle.__drizzle_migrations` advanced to 9.
5. An isolated `damfi_circle_test` database was cloned for integration tests.

## Rolling back

The application can be rolled back by reverting the code; the added columns are nullable/defaulted and do not break the prior
schema. Dropping the new tables is safe for financial history because they contain provider evidence, not the ledger. Take a
backup before any drop. See `rollback-and-recovery.md`.


## Migration 0009 — wallet creation attempts

`drizzle/0009_handy_synch.sql` is additive. It creates `circle_wallet_creation_requests` with a unique
`(user_id, blockchain)` index and a `pending | succeeded | failed` status check. It stores no credential, address before
the provider returns one, or ledger balance. The 0008 financial tables and historical rows are unchanged.


## Migration 0011 — Circle webhook subscriptions

`drizzle/0011_useful_overlord.sql` adds `circle_webhook_subscriptions` (environment, provider subscription id, endpoint,
enabled, timestamps). It stores provider configuration, not secrets. The live sandbox subscription created for testing is
persisted there; it is not required for local mock webhook tests.
