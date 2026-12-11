> **Superseded 2026-12-11:** Noah fiat has been restored. This document is retained as removal history. See
> [provider-ownership.md](./provider-ownership.md) for the active architecture.

# Legacy provider removal

## What was removed

### Code

| Removed | Reason |
| --- | --- |
| `src/lib/noah.ts` | Provider client, signing, endpoint helpers and circuit breaker |
| `src/lib/receiving.ts` (Noah policy) | Replaced by a static fiat-receiving-unavailable policy |
| `src/lib/provider-health.ts` | Noah health checks |
| `src/lib/provider-costs.ts` | Noah cost observations |
| `src/lib/rail-capabilities.ts` | Noah rail evidence |
| `src/app/api/webhooks/noah/route.ts` | Noah webhook receiver |
| `src/app/api/kyc/route.ts` | Noah hosted onboarding |
| `src/app/api/receive/accounts/route.ts` | Noah virtual-account workflow |
| `src/app/api/payouts/**` | Noah channel/quote/payout routes |
| `src/app/api/crypto/workflows/route.ts` | Noah automated-payout workflow |
| `src/app/api/transfers/crypto/route.ts` | Noah on-chain withdrawal; replaced by Circle withdrawals |
| `src/app/admin/{payment-channels,provider-costs,provider-health,workflows}` | Noah-specific admin pages |
| Noah verification scripts | `verify-sandbox`, `sandbox-fund`, `verify-webhooks` |

### Configuration

Removed from `.env.example` and ignored by code:

`NOAH_ENV`, `NOAH_API_KEY`, `NOAH_SIGNING_PRIVATE_KEY`, `NOAH_WEBHOOK_PUBLIC_KEY`, `NOAH_BASE_URL`,
`NOAH_SETTLEMENT_ADDRESS`, `NOAH_DEPOSIT_NETWORK`, `DAMFI_DEPOSIT_FEE_PCT`.

### Dependencies

No Noah SDK or HTTP signature package was installed; the client used `node:crypto` and `fetch`. No dependency removal was
required from `package.json`.

### Documentation

Noah-specific reports and capability documents were removed. The research and capability matrix under `docs/circle/` replace
them. Baseline history remains available in Git.

## What was deliberately retained

| Item | Why |
| --- | --- |
| `users.noah_customer_id` | Historical KYC provenance; never read/written by active code |
| `transactions.noah_ref` | Historical provider reference; unique constraint preserved |
| `virtual_accounts.noah_virtual_account_id` | Historical account record |
| `virtual_accounts` rows | Customer-facing history; UI marks them legacy/inactive |
| `webhook_events` (old table) | Historical event audit, if any |
| `provider_quotes`, `provider_workflows` | Historical provider records; no active writer |
| Journals, entries, balances, transactions | Financial history is immutable and preserved |

These are audit records, not an active integration. No route, service, job or UI path calls the retired provider.

## Verification

Repository scan after removal:

```bash
grep -rin "noah\|blockradar" src scripts tests README.md .env.example
```

Expected remaining matches are limited to:

- legacy column names and comments in `src/db/schema.ts`;
- this document;
- the migration backfill in `drizzle/0008_overrated_crystal.sql`;
- archived Git history (not the working tree).

Blockradar was never integrated in this repository; the scan returns no active or historical Blockradar code.

## Behaviour changes customers will see

- USD/EUR bank receiving accounts: unavailable; legacy details marked inactive.
- Bank/mobile payouts: unavailable (CPN not enabled).
- Hosted KYC: unavailable; verification is operational.
- Conversion/bills: still unavailable.
- Crypto receive: now a real Circle USDC address per network.
- Crypto withdraw: reservation + admin review + Circle execution.
- Internal DamFi transfers: unchanged, ledger-only, no provider call.
