# Noah OpenAPI Contract Inventory

Source: https://docs.noah.com/files/oas-schema.generated.json

OpenAPI: 3.0.3 · Info version: 0.1.3 · SHA-256: ed972e5566b40acaabff3c754be45fd4bbc324d6284f5084ecceb1e274d7b611

Retrieved: 2026-12-06 · Paths: 28 · Schemas: 189

Authentication: every operation uses X-Api-Key; Api-Signature is documented as optional in sandbox when no signing public key is attached and required in production. The spec declares JSON error envelopes and standard status codes.

## Operations

| Method | Path | Operation ID | Summary | Parameters | Required request fields | All request fields | Responses |
| --- | --- | --- | --- | --- | --- | --- | --- |
| POST | /help/{CustomerID} | — | Help Desk Session | CustomerID*, X-Api-Key*, Api-Signature | ReturnURL | ReturnURL | 200, 400, 401, 500 |
| GET | /balances | — | Balances | PageSize, PageToken, X-Api-Key*, Api-Signature | — | — | 200, 400, 401, 500 |
| GET | /channels/{ChannelID}/form | — | Dynamic Form | ChannelID*, CustomerID, PaymentMethodID, Self, X-Api-Key*, Api-Signature | — | — | 200, 400, 401, 500 |
| GET | /channels/{ChannelID} | — | Get Channel by ID | ChannelID*, CryptoCurrency*, FiatAmount, CustomerID, X-Api-Key*, Api-Signature | — | — | 200, 400, 401, 404, 500 |
| GET | /channels/sell | — | Channels | Country, CryptoCurrency*, FiatCurrency, FiatAmount, CustomerID, PaymentMethodID, PageSize, PageToken, X-Api-Key*, Api-Signature | — | — | 200, 400, 401, 500 |
| GET | /channels/sell/countries | — | Countries | CustomerID, X-Api-Key*, Api-Signature | — | — | 200, 400, 401, 500 |
| GET | /customers/{CustomerID} | — | Customer by ID | CustomerID*, X-Api-Key*, Api-Signature | — | — | 200, 400, 401, 500 |
| PUT | /customers/{CustomerID} | — | Create/Update Customer | CustomerID*, X-Api-Key*, Api-Signature | — | Type, FullName, DateOfBirth, Nationality, Email, PhoneNumber, Identities, PrimaryResidence, Type, RegisteredName, Email, RegistrationNumber, EntityType, RegistrationCountry, RegisteredAddress, IncorporationDate, TaxID | 201, 204, 400, 401, 409, 500 |
| POST | /onboarding/{CustomerID} | — | Create Onboarding Session | CustomerID*, X-Api-Key*, Api-Signature | ReturnURL | Metadata, ReturnURL, FiatOptions, Form, CustomerType, Locale | 200, 201, 202, 400, 401, 409, 500 |
| POST | /onboarding/{CustomerID}/prefill | — | Prefill Customer Details | CustomerID*, X-Api-Key*, Api-Signature | — | Type, Token, Type, RegistrationCountry, CompanyName, RegistrationNumber, LegalAddress, IncorporationDate, EntityType, TaxID, PrimaryWebsite, NoWebsiteClarification, BusinessDescription, TradeName, Email, RegisteredForeignBranches, PrimaryPhysicalAddress, OperationalAddressSameAsLegal, OwnershipType, LegalEntityIdentifier, MainBusinessActivity, DurationOfActivity, TaxResidenceCountry, NAICSCode, SourceOfFunds, FinancialsUsd, MonthlyTransactionFrequency, DisclaimerSignatoryFullName, Associates, BusinessAssociates, Type, Identities, PrimaryResidence, Citizenship, TaxResidenceCountry, Email, PhoneNumber, SourceOfIncome, EmploymentStatus, WorkIndustry, FinancialsUsd, TransactionFrequency, Type, MainVirtualAccountPurpose, CustomerPaymentsAdvertisement, ExpectedCounterpartyCount, ExpectedCounterpartyCountries, ExpectedTransactionCount, ExpectedTransactionValue, Type, SolelyResponsible, AccountPurpose | 200, 400, 401, 409, 500 |
| GET | /onboarding/{CustomerID}/prefill/documents/upload-url | — | Get Document Upload URL | CustomerID*, Type*, Side, CountryCode*, AssociateID, X-Api-Key*, Api-Signature | — | — | 200, 400, 401, 500 |
| GET | /prices | — | Prices | SourceCurrency*, DestinationCurrency*, SourceAmount, DestinationAmount, PaymentMethodCategory, Country, X-Api-Key*, Api-Signature | — | — | 200, 400, 401, 500 |
| POST | /hosted-workflows/bank-deposit-to-onchain-address | — | Convert Fiat to Crypto Session | X-Api-Key*, Api-Signature | ReturnURL, CustomerID, DestinationAddress, FiatOptions | CustomerID, ReturnURL, CryptoCurrency, Network, DestinationAddress, FiatOptions, UI, Metadata, BusinessFees | 200, 400, 401, 500 |
| POST | /hosted-workflows/onchain-deposit-to-payment-method | — | Convert Crypto to Fiat Session | X-Api-Key*, Api-Signature | ReturnURL, CustomerID, ChannelID, CryptoCurrency, Network | CustomerID, ReturnURL, ChannelID, FiatAmount, Network, CryptoCurrency, ExternalID, Metadata, BusinessFee | 200, 400, 401, 500 |
| POST | /hosted-workflows/recovery | — | Customer Account Recovery Session | X-Api-Key*, Api-Signature | ReturnURL, CustomerID | CustomerID, ReturnURL, FiatOptions, DestinationCryptoOptions | 200, 400, 401, 500 |
| POST | /workflows/bank-deposit-to-onchain-address | — | Convert Fiat to Crypto | X-Api-Key*, Api-Signature | CustomerID, FiatCurrency, CryptoCurrency, Network, DestinationAddress | CustomerID, FiatCurrency, CryptoCurrency, Network, DestinationAddress, BusinessFees | 200, 400, 401, 403, 409, 500 |
| POST | /workflows/onchain-deposit-to-payment-method | — | Onchain Deposit to Fiat Payout | X-Api-Key*, Api-Signature | Trigger, CustomerID, CryptoCurrency, FormSessionID | Trigger, CustomerID, CryptoCurrency, FiatAmount, FormSessionID, ExternalID, BusinessFee, RefundAddress | 200, 400, 401, 409, 500 |
| GET | /payment-methods | — | Payment Methods | CustomerID*, PageSize, PageToken, Capability, X-Api-Key*, Api-Signature | — | — | 200, 400, 401, 500 |
| GET | /virtual-accounts | — | Virtual Accounts | CustomerID, PageSize, PageToken, X-Api-Key*, Api-Signature | — | — | 200, 400, 401, 500 |
| POST | /virtual-accounts/{VirtualAccountID}/close | — | Close Virtual Account | VirtualAccountID*, X-Api-Key*, Api-Signature | — | — | 200, 202, 400, 401, 409, 500 |
| GET | /virtual-accounts/{VirtualAccountID}/account-letter | — | Account Letter | VirtualAccountID*, X-Api-Key*, Api-Signature | — | — | 200, 400, 401, 403, 404, 500 |
| GET | /customers | — | Customers | PageSize, PageToken, SortDirection, X-Api-Key*, Api-Signature | — | — | 200, 400, 401, 500 |
| POST | /sandbox/fiat-deposit/simulate | — | Simulate Fiat Deposit | X-Api-Key*, Api-Signature | PaymentMethodID, FiatAmount, FiatCurrency | PaymentMethodID, FiatAmount, FiatCurrency, Reference | 200, 400, 401, 500 |
| POST | /sandbox/verification-model | — | Set Sandbox Verification Model | X-Api-Key*, Api-Signature | VerificationModel | VerificationModel | 204, 400, 401, 500 |
| GET | /transactions | — | Transactions | CustomerID, CreatedFrom, CreatedTo, PageSize, PageToken, SortDirection, X-Api-Key*, Api-Signature | — | — | 200, 400, 401, 500 |
| GET | /transactions/{TransactionID} | — | Transaction by ID | TransactionID*, X-Api-Key*, Api-Signature | — | — | 200, 400, 401, 500 |
| POST | /transactions/withdraw | — | Create Withdraw Transaction | X-Api-Key*, Api-Signature | CryptoCurrency, Network, Amount, DestinationAddress, Nonce, TravelRule | CryptoCurrency, Network, Amount, DestinationAddress, GrossAmount, Nonce, ExternalID, Metadata, TravelRule | 202, 400, 401, 402, 409, 500 |
| POST | /transactions/sell | — | Create Sell Transaction | X-Api-Key*, Api-Signature | CryptoAuthorizedAmount, CryptoCurrency, FormSessionID, Nonce | CryptoCurrency, FiatAmount, CryptoAuthorizedAmount, FormSessionID, Nonce, ExternalID | 202, 400, 401, 402, 500 |
| POST | /transactions/sell/prepare | — | Prepare Sell Transaction | X-Api-Key*, Api-Signature | ChannelID, CryptoCurrency | ChannelID, FormSessionID, PaymentMethodID, CryptoCurrency, CustomerID, FiatAmount, CryptoAmount, Quoted, Form, DelayedSell, Version, Self, BusinessFee | 200, 400, 401, 402, 409, 500 |

## Critical contracts

### Prepare sell — POST /transactions/sell/prepare
- Required: ChannelID, CryptoCurrency.
- Exactly one of FiatAmount or CryptoAmount must be supplied; the other is derived. Omitting FiatAmount enables full-liquidation mode.
- Quoted: true opts into fixed-quote behavior. When all form steps are complete, response includes Quote.SignedQuote (opaque bearer) and Quote.Expiry.
- Response may include FormSessionID, PaymentMethodID, NextStep, CryptoAmountEstimate, CryptoAuthorizedAmount, FiatAmount, Rate, TotalFee and Breakdown.
- NextStep.StepID is Vop, Cob or PaymentDetails; complete steps before treating a quote as executable.
- A quote is not an executed transaction.

### Create sell — POST /transactions/sell
- Uses FormSessionID, crypto amount/authorized amount and a stable Nonce/ExternalID.
- Sandbox customer tester@damfi.test is Standard model (provider evidence: EntityVerifications Model=Standard, Status=Approved). Do not assume Reliance-model direct sell.

### Automated payout workflow — POST /workflows/onchain-deposit-to-payment-method
- Required: Trigger, CustomerID, CryptoCurrency, FormSessionID.
- Trigger variants: SingleOnchainDepositSourceTriggerInput, PermanentOnchainDepositSourceTriggerInput, QuotedOnchainDepositSourceTriggerInput.
- SourceAddress is the depositor wallet; response Conditions[].DestinationAddress.Address is the generated deposit address.
- Response can include RuleID (matches Orchestration.RuleID in webhooks) and generated destination address.
- The workflow is created only after a valid payout FormSessionID exists. No separate rule CRUD path exists in this OAS.
- FiatAmount optional for single trigger; forbidden for permanent and quoted triggers.

### Withdraw — POST /transactions/withdraw
- Required: CryptoCurrency, Network, Amount, DestinationAddress, Nonce, TravelRule.
- GrossAmount controls whether the amount is gross (network fee included) or net (fee added).

### Balances — GET /balances
- Returns business/treasury balances, not customer balances.

### Prices — GET /prices
- Indicative pricing only; not an execution endpoint.

## Absent from this OAS
- No separate automated-payout rule list/get/update/disable endpoint.
- No customer balance-conversion endpoint.
- No customer deposit-address-only endpoint; address generation is part of the onchain-deposit workflow response.
- No webhook subscription CRUD endpoint (dashboard-only).

## Known implementation mismatches to fix
- DamFi prepare does not send Quoted, CryptoAmount, PaymentMethodID, NextStep handling or BusinessFee.
- DamFi treats direct sell as generic fiat withdrawal; Standard customer must use the onchain-deposit workflow.
- DamFi lacks the automated-payout workflow and generated deposit-address persistence.
- DamFi crypto catalogue is incomplete (4 assets vs documented 14).
