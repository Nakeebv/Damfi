# Architecture and Scalability

**Date:** 2026-12-06 · **Deployment status:** not deployed · **Model:** modular monolith

## Implemented

| Component | Implementation |
| --- | --- |
| Application | Next.js App Router, React, TypeScript; stateless request handlers |
| Identity | scrypt password hashes, DB sessions keyed by SHA-256 of random token, HttpOnly/SameSite cookies, Secure behind HTTPS |
| Database | PostgreSQL 18 via Drizzle; 12 tables; 7 migrations |
| Ledger | ledger_accounts, journals, journal_entries; append-only; deferred per-currency balance trigger; reversal journals |
| Banking providers | server-only Noah client with timeouts, structured errors, correlation IDs, GET-only retry, circuit breaker |
| Webhooks | ES384 verification, event dedupe, event + financial processing in one DB transaction |
| Rate limiting | PostgreSQL fixed-window buckets shared across instances, applied to auth/financial/webhook/admin routes |
| Caching | no-store for authenticated APIs/pages; public static assets cacheable; security headers globally |
| Reconciliation | admin pages for pending transactions, webhook events, chart of accounts, journals and audit |
| Administration | server-rendered pages + server actions; email allowlist enforced server-side |

## Request and financial flow

1. Request passes security headers, same-origin/CSRF check where mutating, session lookup and shared rate limit.
2. Financial handler opens one DB transaction.
3. Provider call is made without automatic retry for writes; nonce/idempotency is supplied by the caller.
4. A balanced journal and the balance projection are written atomically; provider failure rolls both back.
5. Webhook signature is verified over raw bytes; event insert and financial processing share a transaction, so a failure can be retried by the provider.
6. Customer-facing history is projected from transaction rows; authoritative accounting is the journal.

## Deliberately deferred

| Capability | Reason / trigger |
| --- | --- |
| Durable queue/outbox + worker | Current webhook path is synchronous and transactionally atomic. Add a PostgreSQL-backed queue (SKIP LOCKED) when webhook volume exceeds synchronous request budget or when notifications/recurring reconciliation need independent workers. |
| CDN/WAF | Deployment platform not selected in this milestone. Global security headers and public/private cache policy are ready. Enable CDN/WAF at deployment; never cache /api, /app or /admin. |
| Distributed circuit-breaker state | Circuit is per instance today. Move state to PostgreSQL/Redis when more than one application instance is deployed and provider failures must open across all instances. |
| Read replicas | Reporting/admin queries are currently low volume. Add a read replica when analytics/reporting latency or primary CPU measurably degrades; financial writes and balance checks stay on primary. |
| Table partitioning | journal_entries is the high-volume append candidate. Revisit after measured table size/query latency; no premature partition. |
| Microservices | No organizational or scaling evidence justifies extraction. Keep modular monolith. Candidate future domains: ledger, webhooks/workers, reconciliation. |
| Load balancer/autoscaling | No deployment. App is stateless except DB; multiple instances can share sessions and rate limits today. Drain/health checks required at deployment. |
| Sharding/consistent hashing | No measured distributed-state problem. Do not introduce. |

## Recovery procedures

1. Provider outage: circuit opens; financial writes are not retried automatically. Admin provider health shows state; reconcile uncertain operations before manual retry.
2. Webhook processing failure: transaction rolls back including event row; Noah retry can reprocess. If a job is later queued, use persistent jobs and dead-letter.
3. Database failure: financial writes roll back atomically. Restore managed backups/PITR; replay provider events only after dedupe checks.
4. Worker restart: no worker exists yet; when added, jobs must be persisted before acknowledgement.
5. Rate-limit table growth: reset_at index plus opportunistic pruning; add scheduled cleanup at scale.


## Reservation lifecycle (2026-12-06)

- Payout funds move available -> reserved before a provider write.
- On provider acceptance: reserved -> provider clearing.
- On definite provider rejection: reserved -> available.
- On timeout/5xx: reservation remains; transaction is marked uncertain for reconciliation; no automatic release.
- Webhook settlement/failure can settle or release a reservation that the request handler did not finalize.
- Crypto withdrawal still uses a direct debit journal; reservation lifecycle is not implemented there.

## Queue readiness

No external queue or worker was added. The synchronous webhook path is transactional and retry-safe for provider redelivery, but it is not a durable worker queue. A PostgreSQL-backed job table using `FOR UPDATE SKIP LOCKED`, idempotent handlers, attempts, dead-letter state and a separate worker process is the required next step before webhook volume or notification load exceeds the request budget. Durability must not be claimed until restart/recovery tests run against that implementation.
## Operational dependencies

PostgreSQL, Noah sandbox API, HTTPS reverse proxy for Secure cookies and deployed webhook URL, dashboard-owned Noah webhook subscription, managed backups/PITR, monitoring for provider circuit and webhook lag.