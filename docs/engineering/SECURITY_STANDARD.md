# Security standard

- Sessions are server-validated; customer queries filter by authenticated user id.
- Admin routes use server-side role checks and audit records.
- Provider credentials and RPC URLs are server-only.
- Webhook handlers verify raw-body signatures before persistence or financial processing.
- Financial mutations require idempotency and transaction-safe ownership checks.
- Statements and receipts require authentication; document ownership is checked server-side.
- Output is escaped by React; no HTML injection from provider payloads.
- Errors exposed to customers do not contain secrets or raw provider responses.
- Rate limits apply to login, webhook, payout, withdrawal and statement generation paths.
- Dependency audit is part of release verification.
