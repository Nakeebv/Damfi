# Noah Capability Matrix (corrected 2026-12-06)

**Sources:** 110 sitemap pages, OpenAPI v0.1.3 (28 paths / 189 schemas, SHA-256 ed972e55…), live sandbox reads, corrected prepare tests.
**Customer:** 16512049-c9b7-43d9-85ff-bab184ae4f61 · **Model:** Standard · **KYC:** Approved · **Business balances:** empty.
**Noah business treasury is not customer money.**

| Capability | Endpoint / contract | Actual evidence | Status |
| --- | --- | --- | --- |
| Documentation coverage | 110 sitemap URLs | 74 Markdown + 36 HTML fallback; 0 inaccessible | PASS |
| OpenAPI inventory | https://docs.noah.com/files/oas-schema.generated.json | v0.1.3, 28 paths, 189 schemas | PASS |
| Customer retrieval | GET /customers/{CustomerID} | Model=Standard, Status=Approved | PASS |
| Hosted onboarding / KYC | POST /onboarding/{CustomerID} | Verified customer | PASS |
| USD virtual account | POST /workflows/bank-deposit-to-onchain-address | Real VA persisted; settlement destination is platform-controlled | PARTIAL / CONFIG |
| EUR virtual account | same | Country policy restriction | BLOCKED eligibility |
| NGN virtual account | not documented for this account | none | UNAVAILABLE |
| Fiat-to-crypto onramp | POST /workflows/bank-deposit-to-onchain-address | Workflow exists; destination not customer-owned; no verified deposit lifecycle | PARTIAL / DEFECT |
| Crypto-to-fiat automated payout | POST /workflows/onchain-deposit-to-payment-method | Requires FormSessionID; prepare blocked by zero USDC_TEST; no RuleID/address generated | BLOCKED |
| Direct crypto sell | POST /transactions/sell/prepare + /sell | Standard customer; corrected prepare returns 404 Action=get current account balance; no FormSessionID | BLOCKED / model + funding |
| Fixed-rate quotes | Quoted:true → Quote.SignedQuote/Expiry | Documented; DamFi now requests Quoted and returns quote if present; no quote obtained | BLOCKED (no prepare) |
| Indicative pricing | GET /prices | Documented; app currently uses CoinGecko display feed, not Noah /prices | PARTIAL |
| Internal fiat/fiat exchange | not documented | No execution endpoint | NOT DOCUMENTED |
| ACH | GET /channels/sell + form + prepare | Channel/FormSchema PASS; prepare 404 balance; no transaction | BLOCKED (funding) |
| Fedwire | same | Channel/FormSchema PASS; no prepare | BLOCKED (funding) |
| FedNow | sell channels | Not returned customer-scoped; VA BankingSystems not payout entitlement | NOT AVAILABLE for sell |
| SWIFT | sell channels | Business-scoped only; customer query omitted | BLOCKED eligibility |
| BankLocal NGN | prepare | 500 Unexpected, instances b0678b94…, 6e74f690…; not retried | BLOCKED / NOT TESTED |
| Crypto catalogue | 14 assets / 25 network routes | Documented list; customer UI now shows all with zero balances | PASS catalogue / PARTIAL precision |
| Crypto customer balances | DamFi ledger | All zero from ledger; no fake balances | PASS zero state |
| Business treasury | GET /balances | Items=[]; admin displays separately | PASS empty |
| Crypto deposit address | onchain workflow response only | No FormSessionID; no address generated | BLOCKED |
| Crypto withdrawal | POST /transactions/withdraw | Route exists; no funded balance; reservation gap | BLOCKED / PARTIAL |
| Webhooks | Customer/FiatDeposit/Transaction | Signature/dedupe/atomic local PASS; 0 real events; no subscription | BLOCKED delivery |
| Automated payout rule CRUD | Not in OAS | No list/get/update/disable endpoint | NOT DOCUMENTED |
| Provider auth | X-Api-Key | Read-only calls succeed | PASS |
| Request signing | Api-Signature | Optional sandbox; not configured | PARTIAL |

## Required owner/provider actions

1. Noah account manager: issue USDC_TEST test liquidity to the business account and confirm the Standard automated-payout entitlement. This is the immediate blocker for prepare, FormSessionID, RuleID and deposit address.
2. Noah: confirm FedNow/SWIFT customer eligibility and NGN error cause (instances above).
3. Dashboard owner: create webhook subscription for Customer/FiatDeposit/Transaction.
4. DamFi: implement the onchain workflow and persist generated addresses/RuleID after FormSessionID is obtainable; add crypto withdrawal reservation; resolve the platform vs customer bank-onramp destination.
5. Git owner: restore repository provenance.


## 2026-12-06 pre-funding readiness update

- Fixed quote persistence: implemented (provider_quotes); SignedQuote server-side only; expiry enforced.
- Standard workflow creation: implemented (POST /api/crypto/workflows); BLOCKED until FormSessionID/quote is obtainable.
- Admin workflow/rule monitor: implemented; tables empty, no fabricated state.
- Crypto withdrawal: shared reserve/settle/release lifecycle and deterministic idempotency implemented; no funded test.
- Exact precision: 18-decimal assets remain BLOCKED at ledger scale 8; no partial migration.
- Bank onramp: UI now labels platform settlement; no customer-owned destination contract.

## Important corrections to the previous matrix

- Conversion is not one capability. Bank onramp, Standard automated payout, direct sell and internal exchange are distinct.
- Quoted:true and SignedQuote are documented; the previous claim that no quote lifecycle existed was wrong.
- The ACH 404 is a balance lookup failure, not proof that the channel is invalid. Do not repeat the same call until funded.
- Automated payout has no separate rule CRUD API in OAS; rule creation is the workflow POST.
- Deposit-address generation is part of the workflow response, not a standalone endpoint.
- The customer is Standard, so direct sell is not the appropriate path.
