# Admin control plane

## Implemented

- Verified static inventory of 98 application routes, generated from the actual `src/app` page/route files.
- Eight feature definitions with provider/capability truth. Only statements and receipts are administrator-configurable.
- Statements and receipts feature overrides are persisted in `feature_controls` and enforced server-side with HTTP 503 when unavailable.
- Action registry for provider checks, tracking, reconciliation, statement replacement, receipt reissue, stale recovery and feature updates.
- Admin-only APIs with audit records and required reasons for high-risk/configuration actions.
- Statement lifecycle and PDF inspection.
- Receipt version history and immutable reissue.
- Stale statement-generation recovery.
- Filterable admin audit log.

## Deliberate limitations

- Six system roles and 22 granular permissions are implemented and enforced server-side. The first allowlisted administrator bootstraps Super Administrator only when no active assignment exists; the last Super Administrator cannot be removed.
- Provider-dependent features (crypto deposits/withdrawals, fiat accounts, tracking, onboarding) are read-only in the control plane and derive availability from existing capabilities. They cannot be enabled by a toggle.
- Route inventory is an inspection surface, not a route editor. No arbitrary route registration or code execution is possible.
- Every customer button has not been exhaustively catalogued into the registry; existing Playwright coverage verifies the primary customer flows. Two-person approval remains unimplemented.
- PDFs remain in private PostgreSQL storage. No external encrypted object store exists in the verified deployment environment.
