# Noah Sandbox Support Package — Payout Prepare Failures

**Date:** 2026-12-05 (sandbox only)
**Environment:** https://api.sandbox.noah.com/v1
**Customer:** UUID 16512049-c9b7-43d9-85ff-bab184ae4f61 (synthetic test customer; no personal data included)
**Authentication:** X-Api-Key header (redacted); unsigned sandbox key. No production credential used.
**Request content type:** application/json
**No sensitive beneficiary values, account numbers, tokens or secrets are included.**

## 1. ACH — prepare returns 404

- Endpoint: POST /v1/transactions/sell/prepare
- Channel: BankAch
- Channel ID: 214eab50-e22b-5e0f-b487-37dc1addee90
- Discovery: GET /v1/channels/sell?Country=US&FiatCurrency=USD&CryptoCurrency=USDC_TEST&FiatAmount=100&CustomerID=...
  returned HTTP 200 with this customer-scoped channel.
- Form schema: GET /v1/channels/{ChannelID}/form?CustomerID=... returned HTTP 200.
- Required form paths supplied: AccountHolderName, AccountHolderAddress, BankDetails (AccountNumber, BankCode, AccountType), PaymentPurpose.
  Field values are redacted; they conform to the returned schema.
- Request body shape:

      {
        "ChannelID": "214eab50-e22b-5e0f-b487-37dc1addee90",
        "CryptoCurrency": "USDC_TEST",
        "CustomerID": "16512049-c9b7-43d9-85ff-bab184ae4f61",
        "FiatAmount": "100",
        "Form": { "...documented fields supplied..." }
      }

- Response: HTTP 404

      {"Quote":null,"Type":"ResourceNotFound","Detail":"not found"}

- No transaction or ledger row was created. The same request shape with Quoted:true also returned 404.
- Question for Noah: which resource is missing for a customer-scoped channel that discovery and form retrieval accepted? Is an additional payment-method/session/prepare prerequisite required for BankAch?

## 2. Fedwire — discovered, prepare not executed

- Channel: BankFedwire
- Customer-scoped channel ID: a4c3f754-094b-5f73-9da9-e0f1cb367f31
- Discovery: GET /channels/sell (US/USD/USDC_TEST, CustomerID) HTTP 200.
- Form schema: GET /channels/{ChannelID}/form?CustomerID=... HTTP 200; schema differs from ACH (AccountHolderType, address, bank details, payment purpose).
- Prepare was not submitted: the ACH failure must be resolved first, and no repeated unverified execution is being attempted.
- Question for Noah: is BankFedwire prepare supported for this customer/channel, and what exact bank/routing fields are required by the current schema?

## 3. NGN BankLocal — prepare returns 500 Unexpected

- Channel: BankLocal
- Customer-scoped channel ID: 6345a991-0d2d-520e-8d84-f92c9c8c3172
- Discovery: GET /channels/sell?Country=NG&FiatCurrency=NGN&CryptoCurrency=USDC_TEST&FiatAmount=...&CustomerID=...
  HTTP 200. Rate ~1351.9; FeeConfig 0.2%; Limits min 1487.7 NGN.
- Form fields supplied: BankDetails.AccountNumber, BankDetails.Bank (Access Bank), PaymentPurpose. Values redacted.
- Request body shape:

      {
        "ChannelID": "6345a991-0d2d-520e-8d84-f92c9c8c3172",
        "CryptoCurrency": "USDC_TEST",
        "CustomerID": "16512049-c9b7-43d9-85ff-bab184ae4f61",
        "FiatAmount": "5000" / "2000",
        "Form": { "...documented fields supplied..." }
      }

- Response (twice, separate attempts):

      HTTP 500
      {"Action":"processing request","Detail":"unexpected error while processing your request",
       "Type":"Unexpected","Instance":"b0678b94-8e31-473a-8f2f-4859ba7c3f6c"}
      {"Action":"processing request","Detail":"unexpected error while processing your request",
       "Type":"Unexpected","Instance":"6e74f690-239f-457e-92f3-2f679257e2ec"}

- No transaction or ledger row was created.
- Question for Noah: use the two Instance IDs to trace the provider-side failure. No further repeated submissions are planned.

## 4. FedNow

- Customer-specific US/USD query returned BankFedwire and BankAch only; no FedNow channel.
- Result: NOT OFFERED for this customer. ACH/Fedwire are not substituted.

## 5. SWIFT

- Business-scoped query returned BankSwift (ID 1269c7e1-cd53-5c2e-8cb5-2ca3c5f59675, country XX).
- Customer-scoped query did not return SWIFT.
- Result: customer not eligible / business-scoped only. No customer SWIFT execution attempted.

## 6. Conversion

- Current documented paths include /prices (quote only), /transactions/sell and /transactions/sell/prepare (crypto-to-fiat payout),
  /transactions/withdraw (crypto withdrawal), /workflows/* (on-ramp/off-ramp orchestration).
- There is no documented endpoint that converts an existing customer USD/EUR balance into another customer balance.
- Result: PROVIDER_UNAVAILABLE. Required action: Noah must confirm a conversion API and entitlement for the sandbox account.
  No fake quotes or conversions were created.

## 7. Quotes

- No prepare request reached a state where Noah returned Quote, Quote.Expiry or SignedQuote.
- Result: quote persistence/expiry is blocked pending a successful prepare contract. No fixed expiry was invented.

## 8. Webhooks

- No sandbox webhook subscription is configured (dashboard-only). The database has 0 webhook events.
- A sandbox fiat-deposit simulation returned FiatDepositID 265f1973-c400-535a-9f35-43aa97a1e4b6,
  but no provider-signed event was delivered and no ledger credit was posted.
- Required action (owner/dashboard): create a webhook for Customer, FiatDeposit and Transaction against the DamFi endpoint.
  No registration API is invented.

## 9. Requested Noah actions

1. Investigate ACH prepare 404 for a customer-scoped BankAch channel.
2. Confirm Fedwire prepare requirements and eligibility for the same customer.
3. Trace NGN prepare 500 using the two Instance IDs.
4. Confirm whether any conversion API/entitlement exists for the account.
5. Confirm FedNow is not enabled for this customer.
6. Confirm SWIFT eligibility requirements.
7. Confirm whether customer deposit-address creation exists, and list supported asset/network combinations.
8. Confirm crypto withdrawal and crypto-to-fiat capabilities for this account.

## 10. Crypto-specific questions

- Is there a documented customer deposit-address creation or retrieval API? If yes, provide the endpoint and required fields.
- Which assets/networks are enabled for this sandbox account (USDC, EURC, BTC, ETH; Base, Ethereum, Bitcoin, Solana, etc.)?
- Is /transactions/withdraw enabled for the designated customer? Any Travel Rule or address-ownership requirements beyond the documented fields?
- Is crypto-to-fiat sell enabled independently of the failing BankAch/BankLocal prepare paths?
- Is customer balance-to-balance conversion a supported product, or only /prices (indicative), /transactions/sell (payout) and hosted on/off-ramp workflows?

## 11. Escalation status (2026-12-06)

**NOT SENT.** This repository has no Noah support-channel integration or support contact; the package is ready for the account owner to submit through the Noah dashboard/support channel. No response has been received, so every affected capability remains **BLOCKED**. Do not mark ACH, NGN, Fedwire, FedNow, SWIFT, conversion or crypto available on the basis of this document alone.

To close each blocker, provide the Noah ticket/reference and a response that either:
- confirms the documented contract and entitlement and provides a successful sandbox response; or
- confirms the capability is not enabled and states the required account-manager action.


## 13. 2026-12-06 correction after full docs crawl

- Customer 16512049-c9b7-43d9-85ff-bab184ae4f61 is **Standard model** (EntityVerifications Model=Standard, Status=Approved). Direct sell is not the appropriate Standard path.
- Noah business balances are **empty** (GET /balances Items=[]).
- Corrected prepare request (CryptoAmount, Quoted:true, existing PaymentMethodID) returns **HTTP 404 Action=get current account balance**, Instance 9a4753ff-08c4-4a60-a74a-2155ebb8fa6d. This is a balance lookup failure, not a channel/form defect.
- The OpenAPI and docs document Quoted:true -> Quote.SignedQuote/Expiry. The previous matrix statement that no fixed quote lifecycle existed was incorrect.
- Standard automated payout is POST /workflows/onchain-deposit-to-payment-method. It requires Trigger, CustomerID, CryptoCurrency and FormSessionID; the response can include RuleID and Conditions[].DestinationAddress (generated deposit address). No rule CRUD endpoints exist in the OAS.
- Immediate Noah action: issue **USDC_TEST** test liquidity to the business account and confirm the Standard automated-payout entitlement. Without it, no FormSessionID, quote, RuleID or generated deposit address can be produced.
- Bank onramp defect: the USD virtual account workflow is configured with a platform settlement DestinationAddress, not a verified customer-controlled address. Do not treat its bank deposits as customer USD ledger balances.

## 12. Webhook activation (human dashboard action)

- Endpoint to register: https://<deployed-damfi-host>/api/webhooks/noah (sandbox deployment).
- Event types: Customer, FiatDeposit, Transaction.
- Signing configuration: use the Noah sandbox webhook public key already supported by the handler; no subscription API exists.
- This cannot be completed from the repository; the dashboard owner must perform it.
- Closure evidence: Noah dashboard shows an active subscription; a genuine event is received; signature verifies; event row persists; exactly one journal posts; replay does not duplicate. A locally simulated signed event is not sufficient.
