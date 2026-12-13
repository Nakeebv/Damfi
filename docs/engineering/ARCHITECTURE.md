# DamFi architecture

## Layers

- **Customer experience:** Next.js App Router, Forest Ledger UI.
- **Domain services:** ledger, balances, pricing, withdrawals, deposits, statements, reconciliation.
- **Provider adapters:** Circle (wallets/transfers), Chainstack/Etherscan/JSON-RPC (chain observation), Noah (supported fiat only).
- **Persistence:** PostgreSQL with Drizzle migrations; append-only journals and immutable audit records.
- **Operations:** admin control centre, authenticated cron endpoints, provider health, reconciliation issues.

## Boundaries

- `src/lib/ledger.ts` / `double-entry.ts`: posted accounting.
- `src/lib/customer-balances.ts`: the sole customer balance calculation.
- `src/lib/circle/*`: Circle execution, webhooks and reconciliation.
- `src/lib/chains/*`: independent chain observation, provider health/failover.
- `src/lib/statements.ts`: ledger-derived statement generation.
- `src/lib/noah*`: fiat-only provider operations.

Circle execution and provider balances never enter the customer balance calculation.
