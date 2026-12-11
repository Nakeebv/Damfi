# Circle documentation index

| Document | Contents |
| --- | --- |
| [official-product-research.md](./official-product-research.md) | Circle documentation research, exact endpoints, field names, state enums and sources |
| [official-product-capability-matrix.md](./official-product-capability-matrix.md) | Product/capability matrix, eligibility, credentials, implementation and account limits |
| [architecture.md](./architecture.md) | Module boundary, wallet ownership model, environments |
| [authentication-and-configuration.md](./authentication-and-configuration.md) | Credentials, entity secret, startup validation, server-only rule |
| [wallet-creation.md](./wallet-creation.md) | Wallet set, customer/treasury wallets, ownership, balances |
| [deposit-lifecycle.md](./deposit-lifecycle.md) | Address → webhook → authoritative read → exactly-once credit |
| [withdrawal-lifecycle.md](./withdrawal-lifecycle.md) | Quote, reservation, approval, submission, settlement/release |
| [webhook-processing.md](./webhook-processing.md) | Raw-body ECDSA verification, persistence, idempotency, replay |
| [ledger-integration.md](./ledger-integration.md) | Journals, accounts, decimal arithmetic, traceability |
| [circle-mint-integration.md](./circle-mint-integration.md) | Business balances, instructions, receipts, allocation, redemption |
| [cpn-access-limitations.md](./cpn-access-limitations.md) | CPN requirements and why NGN payouts are unavailable |
| [cctp-status.md](./cctp-status.md) | Why CCTP is not implemented |
| [supported-assets-and-networks.md](./supported-assets-and-networks.md) | USDC networks, token ids, address rules, exclusions |
| [database-changes.md](./database-changes.md) | Tables, constraints, backfills, verification |
| [api-routes.md](./api-routes.md) | Customer, webhook, cron and admin routes |
| [admin-operations.md](./admin-operations.md) | Approval/execution, reconciliation, Mint allocation, audit |
| [testing.md](./testing.md) | Mocked vs real evidence, commands, isolated database |
| [security.md](./security.md) | Secret handling, authorization, webhook/financial safeguards |
| [production-activation.md](./production-activation.md) | Go-live checklist and current blockers |
| [rollback-and-recovery.md](./rollback-and-recovery.md) | Backup evidence, restore, schema/code rollback, incidents |
| [legacy-provider-removal.md](./legacy-provider-removal.md) | Removed provider code/config and retained historical columns |
| [final-acceptance-report.md](./final-acceptance-report.md) | Evidence-based acceptance report, test results, blockers and git state |
