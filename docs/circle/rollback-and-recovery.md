# Rollback and recovery

## Database backup taken before migration

| Item | Value |
| --- | --- |
| Taken (UTC) | 2026-12-11T01:56:59Z |
| Directory | `backups/circle-migration-2026-12-11T01-56-59Z/` |
| Custom dump | `damfi.dump` (SHA-256 `3aeeb65ffa7262b2fc1cdf9f88d65f9379f5a84b2eb6e12516abaab7878f3075`) |
| Plain SQL | `damfi.sql` (SHA-256 `76cdaf1f9120dd4ec1348f5051542e8605bf52fbf0647755c5a37b9d0687bfcd`) |
| Verification | Restored into `damfi_migration_verify`; all 14 tables matched row counts; 8 migrations present |

`backups/` is gitignored; the files remain on the migration host. Copy them to durable storage before production work.

## Restore

```bash
# 1. Stop application writes.
# 2. Create an empty database (never overwrite a live one).
psql "$ADMIN_URL" -c "create database damfi_restore;"

# 3. Verify the dump checksum.
shasum -a 256 backups/circle-migration-2026-12-11T01-56-59Z/damfi.dump
# expect 3aeeb65ffa7262b2fc1cdf9f88d65f9379f5a84b2eb6e12516abaab7878f3075

# 4. Restore.
pg_restore --no-owner --no-privileges --exit-on-error \
  --dbname="$RESTORE_URL" backups/circle-migration-2026-12-11T01-56-59Z/damfi.dump

# 5. Compare counts and the ledger.
psql "$RESTORE_URL" -c "select count(*) from users;"
psql "$RESTORE_URL" -c "select count(*) from journals;"
psql "$RESTORE_URL" -c "select count(*) from journal_entries;"
psql "$RESTORE_URL" -c "select count(*) from drizzle.__drizzle_migrations;"
```

Point `DATABASE_URL` at the restored database only after the comparison passes.

## Rollback of the Circle release

### Code

1. Deploy the previous commit/tag from `main`.
2. Keep the new tables; the old code ignores them.
3. Do **not** revert the migration by dropping tables in production without a fresh backup.

### Schema

Migration 0008 is additive. The old application can run against the new schema because:

- `transactions.provider` and `circle_ref` are nullable;
- `virtual_accounts.provider` has a default;
- new tables are not read by old code.

If a full schema rollback is required:

```sql
-- After a verified backup and with writes stopped.
DROP TABLE IF EXISTS circle_reconciliation_issues;
DROP TABLE IF EXISTS circle_mint_deposits;
DROP TABLE IF EXISTS circle_mint_bank_accounts;
DROP TABLE IF EXISTS circle_webhook_events;
DROP TABLE IF EXISTS withdrawal_requests;
DROP TABLE IF EXISTS circle_transactions;
DROP TABLE IF EXISTS circle_wallets;
DROP TABLE IF EXISTS circle_wallet_sets;
ALTER TABLE transactions DROP COLUMN IF EXISTS circle_ref;
ALTER TABLE transactions DROP COLUMN IF EXISTS provider;
ALTER TABLE virtual_accounts DROP COLUMN IF EXISTS provider;
```

This destroys provider evidence and ownership mapping. Never run it while a withdrawal or deposit is unresolved.

## Circle incident procedures

### Provider outage

- Do not retry financial writes automatically.
- Health page shows the failure; withdrawals stay reserved.
- Reconcile once Circle responds. If a submission's outcome is unknown, read the transaction by id; never resubmit.

### Webhook backlog or failure

- Events are stored with `failed` and an error.
- Fix the cause (mapping, ledger, code) and retry by notification id.
- Do not manually credit a customer from a webhook payload.

### Provider solvency shortfall

- Reconciliation records a critical exception when customer USDC liabilities exceed observed provider USDC.
- Stop withdrawals for the affected network.
- Fund/rebalance treasury wallets from operations; re-run reconciliation.
- Never "fix" the ledger by writing an unsupported entry.

### Duplicate or conflicting ledger posting

- Journals are append-only. Use a reversal journal; never edit an entry.
- Confirm the provider transaction id and the original journal idempotency key first.

## Migration rollback test

Before applying 0008 to any shared environment:

1. Restore the verified backup into a scratch database.
2. Apply the migration.
3. Compare all financial row counts and run the ledger verification.
4. Only then apply to the target environment.
