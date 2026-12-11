# Conversion Workflow Report

**Date:** 2026-12-06 · **Provider:** Noah sandbox · **Verdict:** PARTIAL / BLOCKED

## The four distinct products

| Product | Documented endpoint | Current status | Evidence |
| --- | --- | --- | --- |
| Bank deposit → crypto | POST /workflows/bank-deposit-to-onchain-address (API) or hosted equivalent | PARTIAL / CONFIG DEFECT | USD VA exists; workflow settles to a platform-controlled DestinationAddress. It is not a customer USD ledger deposit and must not be presented as one. |
| Crypto deposit → fiat payout (Standard) | POST /workflows/onchain-deposit-to-payment-method | BLOCKED | Requires FormSessionID; prepare returns 404 Action=get current account balance because business USDC_TEST balance is empty. No RuleID or deposit address generated. |
| Direct crypto-to-fiat sell | POST /transactions/sell/prepare + /transactions/sell | BLOCKED / model | Customer is Standard. Corrected prepare still fails at balance lookup, so no FormSessionID. Direct sell is not the Standard path. |
| Internal customer balance exchange | no documented API | NOT DOCUMENTED | No execution contract; no internal rate is invented. |

## Fixed-rate quotes

- Current prepare contract supports Quoted:true and returns Quote.SignedQuote + Quote.Expiry once all NextStep requirements are complete.
- DamFi now sends Quoted:true, supports XOR FiatAmount/CryptoAmount, and returns quote/nextStep/breakdown fields.
- No quote was obtained: prepare fails at the provider balance lookup. SignedQuote was not decoded, modified or logged.
- Persistence/reuse lifecycle remains unverified and must not be claimed operational.

## Provider evidence

- Customer model: Standard (EntityVerifications).
- Business balances: empty.
- Corrected prepare: HTTP 404, Action=get current account balance, Instance 9a4753ff-08c4-4a60-a74a-2155ebb8fa6d.
- Error mapping now returns provider_balance_required (HTTP 409) instead of a generic provider failure.
- No transaction, quote or ledger posting resulted.

## UI

The old blanket "conversion isn't available" page is replaced by four distinct states. The bank-onramp card is marked setup, not available, because its destination is platform-controlled. The automated-payout card is marked blocked with the exact prerequisite. Direct sell is marked unavailable for Standard. Internal exchange is marked not documented.


## 2026-12-06 pre-funding update

- Prepare now sends Quoted:true and persists SignedQuote/Expiry server-side; the client gets only quote ID/expiry.
- POST /api/crypto/workflows implements the documented QuotedOnchainDepositSourceTriggerInput and persists RuleID/address only from genuine provider responses.
- Expired quote is rejected server-side before a provider call (verified 409).
- Tables provider_quotes and provider_workflows are empty; no FormSessionID, quote, RuleID or address was fabricated.
- Admin /admin/workflows shows persisted quote/workflow state without exposing SignedQuote.

## Next executable step

1. Noah account manager issues USDC_TEST test liquidity.
2. Prepare with CryptoAmount/Quoted returns FormSessionID and Quote.
3. Create the onchain-deposit workflow with Trigger/Conditions/SourceAddress and persist RuleID + generated DestinationAddress.
4. Verify webhook correlation and exactly-once ledger posting.
5. Only then display a deposit address and mark automated payout available.
