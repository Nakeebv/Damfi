# DamFi production readiness

This file records code, test, sandbox and production status separately. Sandbox success is not production approval.

## Verified in sandbox

- Circle wallet creation and address persistence.
- Circle deposit discovery, exact-once ledger credit and historical reconciliation.
- Treasury-funded Base and Ethereum Sepolia withdrawals with Circle as provider source.
- Blockchain observations: blocks, confirmations, finality, USDC log index and gas/fee.
- Circle webhook signature verification, persistence, deduplication and admin retry.
- Noah customer/KYC read-only retrieval and fiat payout-country discovery.
- Noah webhook signature, durable event receipt, exact-once fiat credit, failure and retry state.
- Authenticated cron endpoints for Circle, chain tracking and Noah KYC reconciliation.

## Implemented but not live-provider verified

- Etherscan API V2 client. No `ETHERSCAN_API_KEY` is configured; actual observations use JSON-RPC.
- Solana RPC tracking. No live Solana transaction was available.
- Noah webhook provider delivery. No Noah webhook subscription/delivery evidence is available.
- Noah fiat-account creation. `NOAH_SETTLEMENT_ADDRESS` is a placeholder and the on-ramp workflow is not confirmed as a customer fiat-balance account.
- Noah fiat payouts. The restored Noah sell path is crypto-funded and is not a valid fiat-funded payout product. `getCapabilities().payouts` remains false.
- External scheduler execution. Cron routes are authenticated and tested, but no external scheduler is configured.

## Production requirements

- Production Circle credentials, entity secret and approved products.
- Production Noah credentials, signing key and webhook public key.
- A valid Noah customer-fiat product and settlement semantics, or removal of the account surface.
- A real fiat-funded Noah payout product before payouts can be enabled.
- `ETHERSCAN_API_KEY` and confirmed plan coverage.
- `CRON_SECRET` plus an external scheduler (Vercel Cron or equivalent) calling all three cron routes.
- Rotate previously exposed sandbox credentials.
- Production webhook endpoints and subscription verification.
- Independent security review and reconciliation sign-off.

## Blocked / unavailable

- Noah EUR accounts for restricted jurisdictions.
- Noah NGN account creation was not established.
- Noah crypto deposit-address execution was not established.
- Customer fiat-to-crypto conversion is not implemented.
- Production provider transactions have not been executed.
