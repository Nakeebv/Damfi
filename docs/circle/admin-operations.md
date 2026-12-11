# Admin operations

## Pages

| Page | Purpose |
| --- | --- |
| `/admin` | Operational overview and Circle environment summary |
| `/admin/circle` | Readiness overview, blockers, treasury wallets; no provider probe |
| `/admin/circle/wallets` | Customer wallet mappings, creation attempts/failures, provider transaction references; no provider call |
| `/admin/circle/configuration` | Configuration presence, missing requirements, networks/assets, safeguards |
| `/admin/circle/capabilities` | Full capability matrix with implementation/configuration/approval/verification columns |
| `/admin/circle/security` | Credential presence, entity-secret/recovery handling, webhook preparation, production safeguards |
| `/admin/circle/withdrawals` | Approval and execution queue; reject with reason; reconcile |
| `/admin/circle/webhooks` | Delivery states, signature status, errors, retry |
| `/admin/circle/reconciliation` | Run a pass; open and resolved exceptions |
| `/admin/circle/mint` | Business balances, funding instructions, unmatched receipts, allocation |
| `/admin/ledger` | Journals, accounts and balance verification |
| `/admin/audit` | Immutable admin audit log |
| `/admin/pricing` | Fee rules used by the withdrawal quote |
| `/admin/revenue` | Fee revenue view |

## Common tasks

### Approve and submit a withdrawal

1. Open `/admin/circle/withdrawals`.
2. Verify the customer, amount, fee, network and destination.
3. **Approve** records the reviewer.
4. **Submit to Circle** calls the transfer API with the withdrawal UUID as the idempotency key.
5. Confirm the status becomes `submitted` and a Circle transaction id is stored.
6. Monitor the webhook or press **Reconcile** to re-read the provider state.

The reservation stays until Circle reports `COMPLETE`, `FAILED`, `DENIED` or `CANCELLED`.

### Reject a request

Reject requires a reason. The server releases the reservation, credits the customer's available balance and marks the request
cancelled/failed. The action is audited.

### Retry a webhook

Open `/admin/circle/webhooks`, find a `failed` event, press **Retry**. Processing is idempotent; a processed event is a no-op.
The original signed payload and event id are retained.

### Read configuration readiness

Open `/admin/circle/configuration` and `/admin/circle/capabilities`. They evaluate local configuration and database facts
only. They never call Circle. A green "configured" indicator is not a connection test.

### Run reconciliation

`/admin/circle/reconciliation` → **Run reconciliation**. It:

- re-reads pending withdrawals and applies terminal state;
- re-reads `CONFIRMED`/`SENT` deposits and credits only `COMPLETE`;
- flags stale submissions and unavailable provider reads;
- compares customer USDC liabilities with observed provider wallet USDC and records a critical shortfall exception.

It never edits a customer balance directly and never auto-resolves a shortfall.

### Create a treasury wallet

`POST /api/admin/circle/treasury { network }` creates a DamFi-owned wallet for withdrawal liquidity. It is not a customer
wallet and is never shown to customers. Fund it from operations; do not treat its balance as customer money.

### Allocate a Mint receipt

Only a completed business receipt can be allocated. Enter the customer email and a reason. The route posts the ledger journal,
creates a ledger transaction and marks the receipt allocated. Unmatched receipts remain in the queue.

## Audit

`admin_audit_logs` records actor, action, entity, before/after and reason for approvals, rejections, submissions,
reconciliation runs, webhook retries, treasury creation and Mint allocation. It is append-only.

## Security expectations

- Admin access is enforced server-side on every route/page, not by hiding links.
- A non-admin receives 404, not a redirect that reveals the surface.
- Provider credentials are never rendered. Health output shows only product, status code, latency and a bounded error code.
- High-risk actions require explicit confirmation and, for rejection/allocation, a reason.
