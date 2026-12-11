# Noah Implementation Gap Analysis

**Date:** 2026-12-06 · **Sources:** 110 sitemap pages, OpenAPI v0.1.3 (28 paths/189 schemas), live sandbox customer/balance/channel/payment-method reads, and corrected prepare tests.

## Confirmed environment

- Customer 16512049-c9b7-43d9-85ff-bab184ae4f61: **Standard** model (EntityVerifications Model=Standard, Status=Approved), Nigeria, KYC verified.
- Business balances: **Items: []** (zero digital-currency treasury balance).
- Customer-scoped US/USD sell channels: BankFedwire and BankAch only.
- Payment methods: USD virtual account with BankingSystems Ach, FedNow, FedWire, Swift; payout-to test ACH method exists. BankingSystems describes inbound rails, not sell-channel eligibility.
- Sandbox base: https://api.sandbox.noah.com/v1. No production use.

## Findings

| # | Area | Documented contract | Current / observed | Classification | Required action |
| --- | --- | --- | --- | --- | --- |
| 1 | Documentation coverage | 110 sitemap URLs; current OAS v0.1.3 | All 110 retrieved (74 Markdown, 36 HTML fallback) | PASS | Maintain docs/noah-documentation-coverage.md |
| 2 | Prepare fixed quote | Quoted:true returns Quote.SignedQuote + Quote.Expiry after NextStep completion | DamFi previously never sent Quoted; now sends Quoted:true by default and returns quote/nextStep/breakdown | PARTIAL | No quote obtained because prepare hits missing balance |
| 3 | Prepare amount XOR | Exactly one of FiatAmount or CryptoAmount | DamFi validation now supports both and enforces XOR; UI still sends fiat amount | PARTIAL | Test with funded USDC_TEST |
| 4 | Prepare PaymentMethodID | Optional existing payment method | Client now forwards paymentMethodId; UI does not yet offer saved payout methods | PARTIAL | Add saved-beneficiary selection |
| 5 | Prepare 404 | Documented errors; balance failure may be 404 Action=get current account balance | Corrected request returned 404 Action=get current account balance, Instance 9a4753ff-08c4-4a60-a74a-2155ebb8fa6d | PROVIDER BALANCE REQUIRED | Noah account manager must issue USDC_TEST test liquidity |
| 6 | ACH prepare | Direct sell path; Standard model workflow differs | Customer-scoped channel/form valid; no business USDC_TEST balance | BLOCKED (funding) | Fund USDC_TEST, then re-test; do not call it a channel defect |
| 7 | NGN prepare | BankLocal sell | Previously 500 Unexpected, instances b0678b94… and 6e74f690… | NOT TESTED / PROVIDER ERROR | Re-test only after balance funding; escalate with instances if it persists |
| 8 | Fedwire | Customer channel and distinct form | Channel/form valid; no funded balance | BLOCKED (funding) | Prepare after funding, then workflow |
| 9 | FedNow | Channel eligibility | Not returned in customer-scoped sell channels; BankingSystems list is not payout eligibility | NOT AVAILABLE for sell | Confirm customer enablement with Noah |
| 10 | SWIFT | Customer eligibility | Business-scoped only; customer-scoped query omitted | BLOCKED eligibility | Confirm onboarding/enablement |
| 11 | Standard automated payout | POST /workflows/onchain-deposit-to-payment-method; Trigger, FormSessionID; returns RuleID and Conditions[].DestinationAddress | No implementation; prerequisite prepare fails | BLOCKED (no FormSessionID/balance) | Implement after a prepare FormSessionID is obtainable; no rule CRUD endpoints exist |
| 12 | Fiat-to-crypto onramp | POST /workflows/bank-deposit-to-onchain-address; creates VA + converts deposits to crypto at DestinationAddress | App creates USD VA using a **platform settlement address**, not a customer address; deposit would convert to crypto at platform destination | DEFECT / BUSINESS CONFIG | Do not credit customer USD ledger from this flow. Add customer destination/address ownership workflow or disable "USD balance" claims |
| 13 | Direct sell | SellRequest requires CryptoAuthorizedAmount, CryptoCurrency, FormSessionID, Nonce | App uses createSell for all payouts; Standard model direct-sell path not established | DEFECT / MODEL MISMATCH | Gate direct sell by model; Standard must use onchain workflow |
| 14 | Conversion UI | Multiple distinct products | Previously blanket unavailable; now four distinct states: bank onramp setup, automated payout blocked, direct sell unavailable, internal exchange unavailable | PARTIAL | Connect automated workflow once FormSession exists |
| 15 | Crypto catalogue | 14 assets / 25 networks | UI previously 4 assets; now 14 assets / 25 network routes with zero balances | PARTIAL | Ledger numeric precision is 8 decimals; 18-decimal assets need migration/formatting before funded balances |
| 16 | Crypto customer balances | DamFi ledger | Wallet returns cryptoBalances from balances table for all 14 assets; all zero | PASS (zero state) | Fund/test a crypto deposit before claiming nonzero |
| 17 | Noah treasury | GET /balances is business balance | Admin provider health now displays business treasury items separately; currently empty | PASS (empty) | Never add to customer liabilities |
| 18 | Crypto deposit address | Generated by onchain-deposit workflow response, not standalone | No workflow creation, no address generated | BLOCKED | Requires FormSessionID + funded balance; do not fabricate address |
| 19 | Crypto withdrawal | POST /transactions/withdraw with TravelRule/GrossAmount | Route exists, journaled; no crypto balance; reservation lifecycle not applied | PARTIAL / BLOCKED | Add reserve/settle/release for crypto; test with funded balance |
| 20 | Prices | GET /prices indicative only | Display-only CoinGecko feed; not Noah /prices | PARTIAL | Use Noah indicative prices for supported pairs; never execute |
| 21 | Webhooks | Customer/FiatDeposit/Transaction; RuleExecutionID and Orchestration fields | Signature + dedupe + atomic journals; no real subscription; rule/orchestration fields not handled | PARTIAL | Dashboard subscription; handle RuleExecutionID/Orchestration/RFI/SubStatus |
| 22 | Idempotence | Nonce/ExternalID; retries | Nonce/ExternalID supplied for sell/withdraw; payout idempotency key added | PARTIAL | Ensure every provider write persists intent before call |
| 23 | ACH/NGN classification | Provider errors must be evidence-based | Previous matrix called prepare failures provider defects; 404 is missing balance | CORRECTED | Update matrix; no repeated failing calls |

## Immediate conclusion

The existing "conversion unavailable" and "ACH broken" labels were too broad. The real state is: the customer is Standard, the business has no USDC_TEST balance, and therefore prepare cannot obtain a FormSessionID. The Standard automated-payout workflow is documented, but cannot be created until the provider funding prerequisite and a FormSessionID exist. The bank onramp is configured to a platform destination and must not be presented as a customer USD balance conversion.
