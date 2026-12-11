# Operations runbook

## Routine checks

```bash
npm run verify:env          # credential/environment contract, no Circle call
npm run verify:readiness    # pure readiness, precision and config tests
npm run verify:ledger       # double-entry invariants on the app database
npm run verify:integrity    # disposable DB; requires DAMFI_INTEGRITY_TEST=1
npm run verify:security     # HTTP boundaries against a running app
```

Admin surfaces:

- `/admin/circle` — overall readiness and blockers.
- `/admin/circle/configuration` — presence/dependency view.
- `/admin/circle/capabilities` — one status per capability.
- `/admin/circle/security` — credential presence, safeguards, emergency control.
- `/admin/circle/withdrawals` — approval/execution queue.
- `/admin/circle/webhooks` — receipt/processing/retry.
- `/admin/circle/reconciliation` — exceptions and reconciliation runs.
- `/admin/circle/mint` — business balances, funding instructions, receipt allocation.

## Credential rotation

1. Rotate the Wallets API key and/or entity secret in Circle Console.
2. Update the secret manager.
3. If the entity secret rotates, replace the offline recovery file immediately; the old one is invalid.
4. Set `CIRCLE_CREDENTIALS_ROTATED_AT` to the ISO-8601 rotation time.
5. Restart the deployment so startup validation runs.
6. Run `npm run verify:env` and `npm run verify:readiness`.
7. Do not test with a live transaction as part of routine rotation.

## Provider outage

- Do not retry financial writes automatically. The Circle client retries idempotent GETs only.
- Withdrawals remain reserved while the provider state is unknown.
- Reconcile from provider evidence once Circle responds. Never resubmit a transaction with a new idempotency key.
- If the outage is prolonged, set `CIRCLE_EMERGENCY_DISABLED=true` to stop new operations. Webhook receipt continues.

## Webhook failure recovery

1. Open `/admin/circle/webhooks`.
2. Identify `failed` events and the bounded error text.
3. Fix the local cause (mapping, database, code) before retrying.
4. Retry by notification id. Processing is idempotent; a processed event is a no-op.
5. If the event is for an unknown wallet, restore the mapping or escalate; do not credit manually from the payload.
6. If deliveries stop entirely, check the Circle Console webhook logs and the public endpoint. Do not re-register in the
   pre-API phase.

## Reconciliation

- Scheduled route: `POST /api/cron/circle-reconcile` with `Authorization: Bearer $CRON_SECRET`.
- Admin route: `POST /admin/circle/reconciliation` → Run reconciliation.
- It re-reads pending withdrawals and confirmed deposits, records exceptions, and compares provider USDC coverage with
  customer liabilities.
- A shortfall is a **financial incident**. Stop withdrawals for the affected network, fund/rebalance treasury wallets, and
  re-run reconciliation. Never fix a ledger by editing an entry.

## Emergency disable

Set `CIRCLE_EMERGENCY_DISABLED=true` and restart (or redeploy) so the config loader re-evaluates.

Effect:

- New deposits/address creation, withdrawals, Mint actions and treasury creation are refused.
- Existing pending withdrawals stay reserved.
- Webhook receipt continues so already-arrived deposits are recorded and credited from authoritative evidence.
- Internal DamFi transfers are unaffected.
- Reversing requires `false` and a readiness check; do not flip it without incident review.

## Escalation

| Condition | Escalate to |
| --- | --- |
| Provider solvency shortfall | Finance + engineering leadership; halt withdrawals |
| Duplicate or unbalanced journal | Ledger owner; append-only reversal only |
| Webhook signature failure | Security/engineering; do not weaken verification |
| Account approval or product enablement unclear | Circle account manager |
| Suspected credential compromise | Security incident process; rotate immediately |
| Production activation request | Requires the checklist and a second reviewer |

## Evidence to retain

- Event payloads and notification ids in `circle_webhook_events`.
- Provider transaction evidence in `circle_transactions`.
- Withdrawal state transitions and admin audit records.
- Reconciliation summaries and exception rows.
- No raw credentials in logs, tickets or chat.
