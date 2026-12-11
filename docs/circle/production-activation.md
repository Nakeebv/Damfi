# Production activation

## Current status

**Not production-ready.** No Circle credentials, no verified Circle account approvals, and no live test have been performed.
The application runs honestly with every Circle feature disabled.

## Activation checklist

### 1. Account and legal

- [ ] Confirm the Circle Wallets account is approved for Damcospace and the intended jurisdictions.
- [ ] Confirm the entity secret was generated and registered; store the recovery file offline.
- [ ] Confirm Gas Station policy or native gas funding for every EVM network to be enabled.
- [ ] Confirm the compliance/KYC operating model (no hosted provider is integrated).
- [ ] Confirm the licence/banking analysis for custody of customer USDC.

### 2. Credentials

- [ ] Set `CIRCLE_ENV=production`.
- [ ] Set `CIRCLE_API_KEY=LIVE_API_KEY:…`.
- [ ] Set `CIRCLE_ENTITY_SECRET` (64 hex) from the secret manager.
- [ ] Set `CIRCLE_WALLETS_ENABLED=true` only after the remaining checks.
- [ ] Keep `CIRCLE_MINT_*` and `CIRCLE_MINT_ENABLED=false` unless Mint is separately approved.
- [ ] Set `CRON_SECRET` and schedule `/api/cron/circle-reconcile`.
- [ ] Run `npm run verify:env` in the deployment configuration.

### 3. Database

- [ ] Take and verify a backup (`pg_dump` + restore into a scratch database + row-count comparison).
- [ ] Apply migration 0008 and confirm historical row counts are unchanged.
- [ ] Run the double-entry verification and confirm zero unbalanced journals.
- [ ] Confirm `circle_*` tables exist and are empty (no fabricated provider records).

### 4. Webhook

- [ ] Deploy an HTTPS endpoint that answers HEAD and POST.
- [ ] Create a v2 subscription for `transactions.inbound` and `transactions.outbound`.
- [ ] Send a real test notification and confirm signature verification, event persistence and processing.
- [ ] Confirm a duplicate delivery is a no-op.
- [ ] Confirm a failed event is visible and retryable.

### 5. Wallet smoke test (controlled)

- [ ] Create a treasury wallet on one low-risk network.
- [ ] Create a test customer wallet and retrieve its address.
- [ ] Send a small USDC amount from an external wallet.
- [ ] Confirm the deposit is credited only at COMPLETE and the ledger balances.
- [ ] Request a small withdrawal, approve, submit, and confirm terminal settlement.
- [ ] Repeat with an intentional failure (e.g. bad destination) and confirm release.
- [ ] Reconcile and confirm no open exceptions.

### 6. Controls

- [ ] Configure monitoring for Circle errors, webhook failures and reconciliation exceptions.
- [ ] Confirm admin allowlists are set and least-privilege.
- [ ] Confirm withdrawal limits and the `crypto_withdrawal` pricing rule are correct.
- [ ] Confirm a support/runbook process for stuck withdrawals and provider shortfalls.

### 7. Go/no-go

Do not accept customer funds until every box above is checked and a second reviewer signs off. Enabling wallets before the
webhook and ledger path is verified would risk uncredited deposits.
