# Circle documentation index

**Milestone:** pre-API readiness. No Circle API request, wallet creation, transfer, webhook registration or fund movement
is authorized by this documentation.

## Start here

| Document | Contents |
| --- | --- |
| [pre-api-readiness-report.md](./pre-api-readiness-report.md) | Acceptance evidence for this milestone |
| [official-product-capability-matrix.md](./official-product-capability-matrix.md) | Authoritative capability status, eligibility, credentials and evidence |
| [architecture.md](./architecture.md) | Module boundary, wallet/treasury models, provider/ledger separation, flows |
| [provider-ownership.md](./provider-ownership.md) | Noah fiat / Circle crypto / DamFi ledger ownership and restored routes |
| [sandbox-activation-report.md](./sandbox-activation-report.md) | Actual Noah read-only evidence, settlement-address finding and Circle blocker |
| [sandbox-live-verification.md](./sandbox-live-verification.md) | Actual Circle sandbox wallet creation, addresses, balances, faucet and webhook evidence |
| [reconciliation.md](./reconciliation.md) | Provider transaction discovery, missed-deposit recovery and actual deposit/withdrawal evidence |
| [treasury-withdrawals.md](./treasury-withdrawals.md) | Network-specific DamFi treasury funding, liquidity, concurrency and live Base/Ethereum evidence |
| [blockchain-tracking.md](./blockchain-tracking.md) | Chain observations, confirmations, finality, polling and provider limitations |
| [configuration-reference.md](./configuration-reference.md) | Every environment variable and dependency actually used |
| [credential-inventory.md](./credential-inventory.md) | Recovered credentials, locations, formats and remaining gaps (no values) |
| [configuration-reconciliation.md](./configuration-reconciliation.md) | Old project → current variable mapping, host correction and SDK decision |
| [sandbox-credential-verification.md](./sandbox-credential-verification.md) | Blocked read-only credential/account verification and post-rotation command |
| [sandbox-setup.md](./sandbox-setup.md) | Prepare the testnet account and local configuration without API calls |
| [production-setup.md](./production-setup.md) | Production prerequisites, approvals and activation gates |
| [activation-checklist.md](./activation-checklist.md) | Strict phase checklist; API/webhook activation is future work |

## Product and lifecycle

| Document | Contents |
| --- | --- |
| [wallets.md](./wallets.md) | Wallet sets, customer/treasury wallets, identifiers, signing, recovery, limitations |
| [gas-station.md](./gas-station.md) | Gas sponsorship requirements, EVM SCA eligibility, policy setup, billing |
| [mint.md](./mint.md) | Circle Mint business requirements, balances, funding, receipts, redemption |
| [cpn.md](./cpn.md) | CPN eligibility, corridors, NGN status and documented-vs-approved distinctions |
| [cctp-status.md](./cctp-status.md) | Why CCTP is not implemented |
| [supported-assets-and-networks.md](./supported-assets-and-networks.md) | USDC networks, token ids, precision gate and exclusions |
| [deposit-lifecycle.md](./deposit-lifecycle.md) | Address → verified webhook → authoritative read → exactly-once credit |
| [withdrawal-lifecycle.md](./withdrawal-lifecycle.md) | Quote, reservation, approval, submission, settlement/release |
| [webhook-setup.md](./webhook-setup.md) | Endpoint, events, raw-body verification, idempotency, registration (future) |
| [ledger-integration.md](./ledger-integration.md) | Journals, accounts, decimal arithmetic, traceability |

## Operations and assurance

| Document | Contents |
| --- | --- |
| [operations-runbook.md](./operations-runbook.md) | Config/readiness checks, rotation, incidents, reconciliation, emergency disable |
| [admin-operations.md](./admin-operations.md) | Admin approval/execution, reconciliation, Mint allocation, audit |
| [database-changes.md](./database-changes.md) | Tables, constraints, backfills, verification |
| [testing.md](./testing.md) | Mocked vs real evidence, safe commands, isolated databases |
| [security.md](./security.md) | Secret handling, authorization, webhook/financial safeguards |
| [rollback-and-recovery.md](./rollback-and-recovery.md) | Backup evidence, restore, schema/code rollback, incident procedures |
| [legacy-provider-removal.md](./legacy-provider-removal.md) | Removed provider code/config and retained historical columns |
| [api-routes.md](./api-routes.md) | Customer, webhook, cron and admin routes |
| [authentication-and-configuration.md](./authentication-and-configuration.md) | Credential format, entity secret, server-only rule (superseded by the reference for variables) |
| [official-product-research.md](./official-product-research.md) | Detailed official documentation research with source URLs |
| [final-acceptance-report.md](./final-acceptance-report.md) | Previous implementation acceptance report (retained for history) |
| [production-readiness.md](../production-readiness.md) | Sandbox, production, blocked and unavailable capability status |
| [crypto-receipts.md](../crypto-receipts.md) | Professional crypto receipt, chain evidence and testnet explorer rules |
| [noah-usd-payouts.md](../noah-usd-payouts.md) | Verified Noah payout model limitation and required provider authorization |
| [chainstack.md](../chainstack.md) | Chainstack provider, failover, health and live-verification limitations |
