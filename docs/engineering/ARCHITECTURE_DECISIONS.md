# Architecture decision records

## ADR-001 — Ledger is the customer balance source

- **Context:** Provider wallet balances and ledger balances diverged.
- **Decision:** One server-side balance service derives available/reserved/ledger from posted customer liability accounts. Provider custody is displayed separately.
- **Consequences:** Pending/reserved funds remain part of position; provider balances cannot leak into customer totals.
- **Reversal:** Replace only with another posted-ledger derivation, never a provider balance.

## ADR-002 — Treasury-funded Circle withdrawals

- **Context:** Customer wallets were incorrectly required as withdrawal liquidity.
- **Decision:** Registered network-specific DamFi treasuries fund withdrawals; customer ledgers reserve claims independently.
- **Consequences:** Network liquidity is isolated; customer wallet balances are irrelevant to withdrawal source.
- **Reversal:** Requires a new treasury/liquidity model and migration, not a code shortcut.

## ADR-003 — Statements are ledger snapshots

- **Context:** Statements must be reproducible and auditable.
- **Decision:** Opening/closing/running balances come from ordered posted journal entries. Metadata and row snapshots are persisted with a reference and integrity hash.
- **Consequences:** Statements do not use provider balances or current-balance shortcuts.
- **Reversal:** A new statement schema/version would be required.

## ADR-004 — Provider status and chain status are separate

- **Context:** Circle and blockchain states can disagree.
- **Decision:** Store provider state and independently observed chain state in separate fields; neither silently overwrites the other.
- **Consequences:** Disagreements remain visible for reconciliation.
- **Reversal:** Only through an explicit reconciliation policy.
