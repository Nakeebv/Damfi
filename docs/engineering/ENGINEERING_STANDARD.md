# DamFi engineering standard

## Principles

1. DamFi owns the customer ledger, product rules, pricing and orchestration.
2. Providers supply execution, custody or observation only; they do not define customer balances.
3. Financial state changes are atomic, idempotent and attributable.
4. Provider limitations are explicit; unsupported capabilities are not simulated.
5. Changes must be reversible and preserve historical records.

## Required controls

- Exact decimal/base-unit arithmetic.
- Balanced double-entry journals only.
- Server-side authorization and ownership checks.
- Durable provider event and reconciliation records.
- No secrets in browser bundles, logs or customer documents.
- Tests for success, failure, timeout and duplicate paths.
- Migration review and backup before destructive database changes.

## Change process

Inspect the live implementation, record the affected financial or security boundary, implement the smallest safe change, test regressions, and document live-versus-sandbox evidence. Material architecture decisions use an ADR.
