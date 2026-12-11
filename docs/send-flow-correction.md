# Send Flow Correction Report

**Date:** 2026-12-06 · **Verdict:** PASS for internal Send separation; provider quote flows remain separate and BLOCKED where previously documented.

## 1. Product rule

DamFi Send is a direct DamFi-to-DamFi ledger transfer. It does not require a Noah request, quote, FormSessionID, SignedQuote, expiry, conversion or payout preparation.

## 2. Where the mixing was found

| Location | Issue | Resolution |
| --- | --- | --- |
| /app/send | One tabbed page combined internal transfer, bank payout and on-chain withdrawal | Split into three routes |
| src/app/app/send/send-client.tsx | SendClient owned Tab state and useSearchParams; BankSend and CryptoSend were tabs | Removed tabs; exported InternalSend, BankSendPage, OnchainSendPage |
| BankSend component | Contains legitimate provider preparation/quote code (/api/payouts/prepare, FormSessionID) | Moved to /app/send/bank only |
| CryptoSend component | External withdrawal lifecycle | Moved to /app/send/onchain only |
| src/app/api/transfers/internal/route.ts | No Noah/quote dependency found | Unchanged backend; verified clean |

No quote dependency was found inside the internal transfer route or TagSend component. The misleading part was that provider quote/payout UI lived under the same Send page and URL.

## 3. Exact code changes

- /app/send now renders InternalSend only.
- /app/send/bank renders BankSendPage (external payout; provider quote/preparation legitimate).
- /app/send/onchain renders OnchainSendPage (external crypto withdrawal).
- Removed Tabs, useSearchParams and mixed SendClient wrapper from send-client.tsx.
- Updated wallet/convert links from query-tab URLs to the separate routes.
- Renamed the bank primary action from Get quote to Review payout while retaining Provider quote disclosure on that external route.
- Internal Send header now says Send to a DamFi account and explicitly No provider quote or conversion is involved.

## 4. Internal transfer execution

- Endpoint: POST /api/transfers/internal.
- Auth: session user; recipient resolved by tag/email.
- Ledger: one SQL transaction; sender debit, recipient credit, two signed transaction rows, one balanced journal with idempotency key.
- No Noah import or call exists in the route.
- Insufficient balance enforced by conditional UPDATE; duplicate key returns existing transfer.
- No fee invented: internal transfer fee is 0.00.

## 5. Test evidence

npm run verify:send:

| Check | Result |
| --- | --- |
| Internal route source contains no noah/prepare/quote/FormSession/SignedQuote | PASS — clean |
| Internal Send review renders direct transfer | PASS |
| Review made no /api/transfers, /api/payouts or /api/crypto request | PASS — none |
| Bank payout is a separate route | PASS |
| On-chain withdrawal is a separate route | PASS |
| Historical idempotency key replay | PASS — duplicate true; no new row |
| Self-transfer rejected | PASS — 400 |
| Invalid recipient rejected | PASS — 404 |
| Insufficient balance rejected | PASS — 400 |
| Financial row counts before/after | PASS — transactions 9, journals 5, balances 2, unchanged |

Screenshots:
- docs/screenshots-send/send-review.png
- docs/screenshots-send/bank-payout.png
- docs/screenshots-send/onchain-withdraw.png

## 6. Atomicity and history

- Existing P2P journals remain balanced; verify:ledger passes 5 journals / 10 entries.
- The route has always used a DB transaction around debit, credit, transaction rows and journal; the UI split did not change backend accounting.
- Historical concurrency (two concurrent USD 50 sends), overdraft, self-transfer and invalid-recipient tests from the prior milestone remain valid and were not rerun with new financial writes.
- No historical transaction, journal, balance or amount was modified.

## 7. Quote flows retained independently

- /api/payouts/prepare still sends Quoted:true and persists fixed quotes when Noah returns one.
- /api/crypto/workflows still requires a quote and FormSessionID; expired quote rejection is verified (409).
- Bank payout still uses provider preparation; it is not mixed into internal Send.
- On-chain withdrawal still uses the reserve/settle/release lifecycle.

## 8. Remaining blockers

- Noah USDC_TEST funding and Standard automated-payout entitlement remain required for provider quote/workflow execution.
- Bank onramp remains platform-settlement labelled, not a customer personal address.
- Asset precision for 18-decimal assets remains blocked.
- Git provenance remains BLOCKED (no .git).

## 9. Invariants

Before/after: users 3, transactions 9, journals 5, entries 10, tester USD 7,399.35, recipient USD 1,351.00. No financial rows created by the Send tests.
