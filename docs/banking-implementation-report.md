# Banking Operations, Reliability and Security — Implementation Report

**Date:** 2026-12-06 · **Environment:** Noah sandbox · **Overall verdict:** PARTIAL

## A. Executive verdict

| Domain | Verdict |
| --- | --- |
| Banking API coverage | PARTIAL — inventory complete; provider-execution routes blocked |
| Noah provider integration | PARTIAL / BLOCKED — auth, KYC, USD VA and discovery work; prepare/payouts fail provider-side |
| Customer banking UI | PARTIAL — real balances/account/forms; payout unavailable until provider works |
| Admin banking operations | PASS — real pricing, channels, health, ledger, reconciliation, audit |
| Ledger and accounting | PASS — balanced journals, historical reconstruction, reversal support, trigger guard |
| Webhooks and async processing | PARTIAL — signature/dedupe/atomic financial processing PASS; provider delivery blocked; durable queue deferred |
| Security | PASS for tested boundaries; residual CSP/WAF/MFA not deployed |
| Scalability and reliability | PARTIAL — stateless DB sessions, shared rate limits, circuit breaker, headers; queue/CDN/replicas deferred |
| Testing | PASS — typecheck/lint/build/Playwright/ledger/webhooks/security/fresh migrations |
| Git and release readiness | BLOCKED — no .git metadata; no verified diff or commit |

## B. Confirmed defects fixed

1. Webhook event persistence before processing could lose a financial event on retry. Fixed with one DB transaction.
2. Fiat deposit webhook credited projection only. Fixed with balanced provider-settlement/customer-liability journal.
3. Payout and crypto withdrawal debited projection only. Fixed with balanced journals.
4. Rate limiting was per-instance. Replaced with PostgreSQL buckets and applied to sensitive routes.
5. Provider client lacked timeout classification, circuit breaker, correlation IDs and GET-only retry. Added.
6. Session cookie could be insecure in production. Now Secure behind HTTPS.
7. Missing security headers and authenticated no-store caching. Added.
8. Webhook test fixture residue. Cleanup fixed and residue removed.

## C. Provider outcome

- KYC and USD virtual account remain verified.
- ACH prepare returns provider HTTP 404 ResourceNotFound with a complete documented form.
- NGN prepare returns provider HTTP 500 Unexpected (instances b0678b94…, 6e74f690…).
- Fedwire prepare not submitted pending the ACH contract; no eligibility claim.
- FedNow not offered for the customer.
- SWIFT business-scoped only.
- Conversion has no documented balance-to-balance execution endpoint.
- Webhook dashboard subscription absent; 0 real events.
- No payout rail is marked operational.

## D. Ledger

- 5 journals, 10 entries; every journal balanced per currency; customer liabilities equal projections.
- 9 transactions remain; funding and P2P history unchanged.
- New financial paths (payout, withdrawal, deposit webhook) post journals; external provider writes are not retried automatically.
- Reversing-journal helper exists; no posted journal is edited.
- Database rejects unbalanced journals at commit.

## E. Security

See docs/security-review.md. 14/14 HTTP boundary checks pass. Customer/admin isolation, CSRF, webhook signatures, shared rate limits, secure cookies and cache headers verified. CSP/WAF/MFA remain deployment or future work.

## F. Scalability

See docs/architecture-and-scalability.md. App is stateless with DB sessions and shared rate limits. Durable queue/outbox, CDN/WAF, distributed circuit state, read replicas and partitioning are deliberately deferred with measurable triggers; no microservices or sharding introduced.

## G. Migrations and files

- drizzle/0005_purple_black_cat.sql — shared rate-limit buckets.
- drizzle/0006_glorious_groot.sql — conditional journal check constraints.
- src/db/schema.ts — rate_limit_buckets, journal check constraints.
- src/lib/noah.ts — timeout, circuit breaker, correlation logging, GET-only retry.
- src/lib/rate-limit.ts — PostgreSQL limiter, enforceRateLimit, userKey.
- src/lib/auth.ts — Secure cookie behind HTTPS.
- src/app/api/webhooks/noah/route.ts — atomic event+processing, deposit/refund journals.
- src/app/api/payouts/route.ts, prepare/route.ts, transfers/crypto/route.ts, transfers/internal/route.ts, receive/accounts/route.ts, kyc/route.ts, auth/login/route.ts, auth/signup/route.ts — rate limits and/or journals.
- next.config.ts — security/cache headers.
- scripts/verify-security.mjs, scripts/verify-webhooks.mjs cleanup.
- docs/banking-api-inventory.md, noah-capability-matrix.md, architecture-and-scalability.md, security-review.md, banking-test-evidence.md, this report.

## H. Remaining blockers

1. Noah must investigate ACH prepare 404 and NGN prepare 500 (support package).
2. Fedwire prepare contract and customer eligibility must be confirmed.
3. FedNow unavailable; SWIFT customer eligibility missing.
4. Conversion requires a Noah execution API/entitlement.
5. Dashboard owner must create webhook subscription for Customer/FiatDeposit/Transaction.
6. Quotes cannot be persisted without a successful provider quote; settlement cannot be proven without a payout.
7. Crypto deposit-address issuance unavailable; crypto withdrawal lacks balance.
8. Git repository/remote/provenance must be restored by the owner; no safe local reconstruction exists.
9. Durable queue/outbox and CDN/WAF are deferred until deployment/worker infrastructure exists.

## I. Confirmation

No production credential, endpoint, mainnet transaction, real-money movement or deployment occurred. No funding/P2P was repeated. Test fixtures were cleaned up. No secret is recorded.

## J. Reservation lifecycle update (2026-12-06)

- Payout execution now uses two phases: reserve available customer funds to a reserved liability, then settle to provider clearing on provider acceptance or release back on definite rejection.
- Provider timeout/5xx leaves the reservation in place and returns an uncertain pending result; it is not automatically released or marked failed.
- Webhook settlement can recognize a reservation that the application did not finalize (settle) and failure can release or reverse it.
- `npm run verify:lifecycle` passes 8/8 rolled-back ledger checks; no customer balance changed.
- Crypto withdrawal still uses a direct journal and has no reservation lifecycle; it remains unverified because no crypto balance exists.
- Provider prepare still fails, so no payout reservation was submitted to Noah and no provider settlement was proven.

## K. 2026-12-06 docs-audit correction

The previous matrix incorrectly treated conversion and ACH as one blanket failure. Full sitemap crawl (110 URLs) and OAS audit (v0.1.3, 28 paths, 189 schemas) established:

- Customer is Standard model; business balances are empty.
- Corrected prepare returns 404 Action=get current account balance, proving a funding prerequisite.
- Quoted:true and SignedQuote/Expiry are documented; the old claim of no quote lifecycle was wrong.
- Standard automated payout workflow is documented; it requires FormSessionID and can return RuleID and a generated DestinationAddress.
- Conversion is four distinct products, now shown separately in /app/swap.
- Crypto catalogue expanded to 14 assets / 25 network routes in the customer portfolio; all balances are zero from the DamFi ledger.
- Admin provider health now shows Noah business treasury balances separately (currently empty).
- Bank onramp currently settles to a platform destination; it is marked setup, not available, and must not be treated as a customer USD balance.

See docs/noah-documentation-coverage.md, docs/noah-openapi-inventory.md, docs/noah-implementation-gap-analysis.md, docs/noah-capability-matrix.md, docs/crypto-portfolio-report.md and docs/conversion-workflow-report.md.