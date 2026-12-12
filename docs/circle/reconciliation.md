# Circle reconciliation and deposit discovery

Circle webhooks are the primary signal, but they are not guaranteed. A deposit can be missed when the subscription was
created after the deposit, when the endpoint is unavailable, or when delivery fails.

## Provider discovery

`runCircleReconciliation` now:

1. Loads all persisted customer/treasury wallet IDs.
2. Calls `GET /v1/w3s/transactions` with `walletIds`, `includeAll=true`, `pageSize=50`, `order=DESC`.
3. Follows the `Link` header `rel="next"` and uses the provider's `pageAfter` cursor for subsequent pages.
4. Matches `walletId` to `circle_wallets.circleWalletId`; no email or amount matching is used.
5. Runs inbound transactions through the same authoritative `applyInboundTransaction` validation as a webhook.
6. Applies outbound provider states to known withdrawal requests.
7. Records unmatched provider wallets/transactions as reconciliation exceptions; it never credits an unknown customer.
8. Continues past one bad provider transaction and records the error without aborting the whole pass.

The function never edits a customer balance itself. Journal postings are idempotent and only occur through the deposit
service.

## Actual recovery

A real 20 USDC deposit was created before the webhook subscription and never produced an inbound delivery. The new
discovery path found it at `COMPLETE`, matched the tester wallet and destination, credited the ledger exactly once, and
returned `creditedDeposits=1`. A second pass returned `creditedDeposits=0` and did not add another journal.

Admin trigger: `POST /api/admin/circle/reconciliation` (authenticated, audited). Scheduled trigger:
`POST /api/cron/circle-reconcile` with `Authorization: Bearer CRON_SECRET`.

## Limits

- Provider pagination is capped at 20 pages per pass in code.
- A wallet set above 500 wallets is reported as partial.
- Solvency comparison treats provider assets versus customer liabilities separately; a 0.03 USDC DamFi fee remains a
  provider asset and is not a customer balance.
- Reconciliation does not fabricate provider transactions or backfill webhook records.
