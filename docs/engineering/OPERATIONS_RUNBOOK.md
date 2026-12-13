# Operations runbook

## Scheduled jobs

Authenticated with `CRON_SECRET`:

- `POST /api/cron/chain-tracker` — chain observations and provider health.
- `POST /api/cron/circle-reconcile` — Circle reconciliation and tracking.
- `POST /api/cron/noah-reconcile` — Noah customer/KYC refresh.

Current local environment executes these manually. Production requires an external scheduler and recorded last-success/last-failure monitoring; this remains unverified.

## Incidents

1. Stop new financial execution if ledger integrity or provider ambiguity is suspected.
2. Preserve reservations for uncertain provider outcomes.
3. Inspect admin reconciliation, provider health and webhook events.
4. Reconcile against provider records before any retry.
5. Record corrective journals only through the ledger adjustment process.

## Deployment

Require typecheck, lint, build, unit/integration/security/ledger tests, migration validation, backup and post-deploy health checks. Roll back application and migrations together where safe.
