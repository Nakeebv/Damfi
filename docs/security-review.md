# Security Review — Banking APIs

**Date:** 2026-12-06 · **Scope:** customer/admin HTTP surfaces, sessions, provider calls, webhooks, ledger writes.

## Controls verified

| Control | Evidence |
| --- | --- |
| Authentication | unauthenticated /api/wallet and /api/transactions -> 401 |
| Admin authorization | customer /admin -> 404; unauthenticated /admin -> 404; admin page -> 200 |
| Customer isolation | wallet returns only session customer's balances; no customer ID parameter accepted |
| CSRF / same-origin | cross-origin transfer -> 403 |
| Webhook authenticity | unsigned and invalid signature -> 401; valid ES384 accepted |
| Replay/dedupe | duplicate event -> duplicate true, one ledger credit |
| Rate limiting | login limit -> 429; shared DB buckets |
| Cache safety | authenticated API Cache-Control private, no-store |
| Security headers | nosniff, DENY framing, Referrer-Policy, Permissions-Policy, CORP, HSTS |
| Session cookie | HttpOnly, SameSite=Lax, Secure behind HTTPS proxy |
| Passwords | scrypt + per-password salt + timing-safe compare |
| SQL injection | Drizzle parameterized queries; no string-concatenated SQL with user input |
| Secrets | server-only env; no key/password rendered; docs/report redacted |
| Dependencies | npm audit --omit=dev: 0 vulnerabilities |
| Audit trail | admin pricing before/after + actor + reason |
| Ledger immutability | append-only; unbalanced journal rejected by deferred trigger |

## Defects fixed

1. Session cookie could be non-Secure in production. Now Secure for HTTPS proxy requests.
2. Webhook event row was committed before processing, so a failed financial step could not be retried. Now event + processing are one transaction.
3. Payout, crypto withdrawal and deposit webhooks previously changed projections only. All now write balanced journals.
4. Rate limiting was process-local. Now PostgreSQL-backed.
5. No security/cache headers. Added globally with authenticated no-store.

## Residual risks / not deployed

- No strict CSP yet: Next.js inline bootstrap scripts require a nonce/hash design; adding an unsafe policy would be worse than none. Add CSP with nonces at deployment.
- No CDN/WAF/bot protection because deployment is not in scope.
- Circuit-breaker state is per instance; multi-instance deployments need shared state.
- No MFA/device management for customer accounts; not in this milestone.
- Rate limiting is fixed-window and IP/user keyed; monitor for NAT and shared-IP effects.
- Provider request signing is not configured in sandbox; production requires it.
- Admin access is an email allowlist, not a full RBAC model with roles; single admin tier today.
- Dependency audit is clean at this revision; re-run in CI.

## Test evidence

`npm run verify:security` -> 14/14 checks pass against the running app (see docs/banking-test-evidence.md).