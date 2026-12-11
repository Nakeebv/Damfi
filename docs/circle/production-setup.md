# Production setup

**Status:** not authorized. This document describes prerequisites; it does not authorize a production API call, wallet,
transfer, webhook registration or customer funds.

## 1. Eligibility and approval

- Circle Wallets account approved for the Damcospace legal entity and target jurisdictions.
- Compliance/KYC operating model approved (Noah hosted onboarding is the fiat path where HTTPS and provider policy allow).
- Gas Station eligibility and billing approved for the EVM networks in use.
- Circle Mint: separate institutional approval, KYB and jurisdiction review. Do not imply Mint access from Wallets access.
- CPN: separate OFI/BFI onboarding. Do not imply NGN payouts from Wallets access.

Record approvals explicitly with `CIRCLE_WALLETS_ACCOUNT_APPROVED`, `CIRCLE_MINT_ACCOUNT_APPROVED` and the CPN record
flags. These flags are assertions by an operator, not proof; evidence must be retained outside the repository.

## 2. Production credentials and environment

- `CIRCLE_ENV=production`.
- `CIRCLE_API_KEY` is a `LIVE_API_KEY:KEY_ID:SECRET` key.
- `CIRCLE_ENTITY_SECRET` is the registered 64-hex secret; the recovery file is offline and access-controlled.
- Mint key is separate and only set if Mint is approved.
- `CIRCLE_ACTIVATION_ENABLED=true` only after every other gate.
- `CIRCLE_EXTERNAL_PROBES_ENABLED` stays false until the controlled activation phase.
- `APP_URL` is HTTPS, `COOKIE_SECURE=true`.
- `CRON_SECRET` is a strong random value.
- All secrets live in an approved secret manager, not in Git or the database.
- Record `CIRCLE_CREDENTIALS_ROTATED_AT`.

## 3. Treasury and liquidity

- Create treasury wallets only after activation, one per enabled chain, through the admin route.
- Fund them from operations; never treat a treasury balance as a customer balance.
- Confirm the accounting model for deposits held in customer wallets versus treasury withdrawals.
- Define rebalancing and reconciliation ownership.
- Confirm Gas Station policies or native gas funding for every EVM chain.
- Confirm Solana fee-payer behavior separately.

## 4. Database and ledger

- Take and verify a backup before migration; restore into a scratch database and compare.
- Apply additive migrations, then verify historical row counts and the double-entry ledger.
- Confirm `circle_*` tables exist and contain no fabricated provider data.
- Run the safe isolated integrity command.
- Do not reseed or truncate the production database.

## 5. Risk controls

- Set `crypto_withdrawal` pricing, min/max limits and approval policy.
- Confirm admin allowlists and least privilege.
- Confirm emergency disable procedure and on-call ownership.
- Confirm monitoring for Circle errors, webhook failures, reconciliation exceptions and solvency shortfall.
- Confirm sanctions/compliance transaction screening obligations with counsel.

## 6. Webhook preparation

- Public HTTPS endpoint answering HEAD and POST.
- Register the subscription only in the controlled webhook phase.
- Verify a signed delivery, duplicate handling and authoritative transaction re-read.
- Do not enable customer credits before this is proven.

## 7. Activation sequence

See [activation-checklist.md](./activation-checklist.md). Production flows are gated by configuration validation:

- production Wallets require activation and account approval;
- Mint requires approval before enablement;
- external probes require activation;
- webhook endpoint must be HTTPS.

## 8. Open blockers in this checkout

- No Circle credentials or account approvals.
- No entity secret or recovery file.
- No funded treasury wallet.
- No webhook subscription or delivery.
- No live API verification.
- No production change control sign-off.

Until these are closed, the correct status is **not production-ready**, and every Circle feature remains unavailable.
