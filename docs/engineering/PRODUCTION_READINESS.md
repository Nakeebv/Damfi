# Production readiness register

| Area | State |
|---|---|
| Ledger and customer balances | Implemented, automated tested |
| Circle deposits/withdrawals | Sandbox verified |
| Treasury withdrawals | Sandbox verified |
| Circle webhooks | Sandbox delivery verified |
| EVM chain observation | Sandbox verified via fallback |
| Chainstack | Code implemented; live endpoints BLOCKED |
| Ethereum/Base/Arbitrum/Optimism/Polygon fallback health | Healthy at last check |
| Polygon Amoy | Recovered via verified PublicNode endpoint |
| Chainstack WebSockets | BLOCKED — no endpoint/plan |
| Dual-provider comparison | BLOCKED — one provider configured |
| Noah customer/KYC | Sandbox read verified |
| Noah USD bank payouts | BLOCKED — crypto-to-fiat product only |
| Fiat/crypto receipts | Immutable persisted versions; server PDF verified |
| Account statements | Idempotent, ledger-tested, server PDF/hash/delivery verified |
| External scheduler | BLOCKED — no deployed scheduler evidence |
| Mainnet | BLOCKED — no production endpoints/approvals |
| Production verification | Not performed |

## Required production configuration

Chainstack endpoints, production Circle credentials/approvals, Noah credentials/product authorization, `CRON_SECRET`, external scheduler, production webhook endpoints, monitoring/alerts, backups and rollback verification.
