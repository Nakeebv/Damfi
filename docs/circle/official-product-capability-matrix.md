## Authoritative status (this checkout, pre-API readiness)

The status values below are produced by `evaluateCircleReadiness()` in `src/lib/circle/readiness.ts` and rendered at
`/admin/circle/capabilities`. Recovered testnet credentials are present only in the gitignored local environment; the account still has **no verified
approvals**, so no capability is externally verified. "Implemented" never means "connected".

| Capability id | Status | Implemented | Configured | Approval dependency | Evidence |
| --- | --- | --- | --- | --- | --- |
| `wallets.wallet_sets` | `IMPLEMENTED_NOT_CONFIGURED` | Yes | No | Account + credentials | `wallets.ts`, `circle-config.test.ts` |
| `wallets.customer_wallets` | `IMPLEMENTED_NOT_CONFIGURED` | Yes | No | Production account approval | `wallets.ts`, integration test |
| `wallets.treasury_wallets` | `IMPLEMENTED_NOT_CONFIGURED` | Yes | No | None (operator funding) | `wallets.ts`, readiness |
| `wallets.addresses` | `IMPLEMENTED_NOT_CONFIGURED` | Yes | No | Account + credentials | `wallets.ts`, readiness |
| `wallets.balances` | `IMPLEMENTED_NOT_CONFIGURED` | Yes | No | Account + credentials | `wallets.ts`, readiness |
| `wallets.transfers` | `IMPLEMENTED_NOT_CONFIGURED` | Yes | No | Production account approval | `withdrawals.ts`, integration test |
| `wallets.transaction_status` | `IMPLEMENTED_NOT_CONFIGURED` | Yes | No | Account + credentials | `transactions.ts` |
| `wallets.address_validation` | `IMPLEMENTED` | Yes | Yes | None | `catalog.ts`, precision test |
| `wallets.signing_apis` | `NOT_APPLICABLE` | No | No | None | Not a DamFi product |
| `wallets.entity_secret` | `IMPLEMENTED_NOT_CONFIGURED` | Yes | No | Entity secret registration | `entity-secret.ts`, unit test |
| `wallets.recovery` | `NOT_APPLICABLE` | No | No | Operator custody | `operations-runbook.md` |
| `gas_station` | `REQUIRES_CIRCLE_APPROVAL` | Yes (SCA + flag) | No | Gas Station policy | `gas-station.md` |
| `mint.balances` | `REQUIRES_CIRCLE_APPROVAL` | Yes | No | Mint institutional approval | `mint.ts`, `mint.md` |
| `mint.funding` | `REQUIRES_CIRCLE_APPROVAL` | Yes | No | Mint + verified bank account | `mint.ts` |
| `mint.allocation` | `REQUIRES_CIRCLE_APPROVAL` | Yes | No | Mint approval | `mint.ts`, ledger |
| `mint.redemption` | `REQUIRES_CIRCLE_APPROVAL` | Yes (gated) | No | Mint + verified bank | `mint.ts` |
| `mint.customer_virtual_accounts` | `UNAVAILABLE` | No | No | N/A (product does not provide) | `mint.md` |
| `cpn.fiat_payouts` | `REQUIRES_CIRCLE_APPROVAL` | No | No | CPN onboarding + routes | `cpn.md` |
| `cpn.ngn_payouts` | `REQUIRES_CIRCLE_APPROVAL` | No | No | CPN Nigeria corridor | `cpn.md` |
| `cctp` | `DOCUMENTED_NOT_IMPLEMENTED` | No | No | Permissionless contracts | `cctp-status.md` |
| `assets.eurc` | `DOCUMENTED_NOT_IMPLEMENTED` | No | No | Separate custody verification | `supported-assets-and-networks.md` |
| `conversion` | `UNAVAILABLE` | No | No | None | Mint FX is business-only |
| `webhooks.verification` | `IMPLEMENTED_NOT_CONFIGURED` | Yes | No | Credentials + endpoint | `webhooks.ts`, unit test |
| `webhooks.processing` | `IMPLEMENTED_NOT_CONFIGURED` | Yes | No | Credentials + endpoint + tables | `webhook-processor.ts`, integration |
| `reconciliation` | `IMPLEMENTED_NOT_CONFIGURED` | Yes | No | Credentials + `CRON_SECRET` | `reconciliation.ts` |
| `precision` | `IMPLEMENTED` | Yes | Yes | None | `decimal.ts`, precision test |
| `emergency_disable` | `IMPLEMENTED` | Yes | Yes | None | `config.ts`, runbook |
| `internal_transfers` | `IMPLEMENTED` | Yes | Yes | None (no Circle call) | `transfers/internal/route.ts` |

The detailed product tables below add documented capabilities and account-specific limitations.

# Circle official product capability matrix

**Last reviewed:** 2026-12-11
**Evidence:** Circle's official documentation and OpenAPI specifications, recorded in
[official-product-research.md](./official-product-research.md).
**Account-specific status:** no Circle credential is committed to this repository. Recovered local testnet values remain
unverified and unapproved. Nothing below is a claim that the
account is approved for a product. "Implemented" means the code path exists and is tested against a mocked transport; "live
verified" means it was exercised against Circle, which it was not.

## How to read this table

- **Documented** — Circle documents the capability and the API/SDK operation.
- **Implemented** — DamFi has a server-side implementation and a test.
- **Enabled here** — the deployment has the credential and operator switch. In this checkout every Circle feature is
  disabled because credentials are absent.
- **Eligibility** — the prerequisite Circle states; DamFi holds none of these approvals in this environment.

## A. Circle Wallets (developer-controlled)

| Capability | Documented operation | Eligibility / credential | Environments | Assets / networks | Implemented | Enabled here |
| --- | --- | --- | --- | --- | --- | --- |
| Create wallet set | `POST /v1/w3s/developer/walletSets` | Circle Wallets account, `CIRCLE_API_KEY`, registered `CIRCLE_ENTITY_SECRET` | Testnet + mainnet, one host (`api.circle.com`) | Any supported chain | Yes (`ensureWalletSet`) | No |
| Get wallet set | `GET /v1/w3s/walletSets/{id}` | Same | Same | — | Yes | No |
| Create customer wallet | `POST /v1/w3s/developer/wallets` | Same | Same | `BASE`, `ETH`, `MATIC`, `SOL`, `ARB`, `OP` (+ testnets) | Yes (`requestCustomerWallet`; gated) | No |
| Create treasury wallet | `POST /v1/w3s/developer/wallets` | Same | Same | Same | Yes (admin action) | No |
| Retrieve wallet | `GET /v1/w3s/wallets/{id}` | Same | Same | — | Yes | No |
| List wallets | `GET /v1/w3s/wallets` | Same | Same | — | Used for health check | No |
| Wallet token balances | `GET /v1/w3s/wallets/{id}/balances` | Same | Same | USDC | Yes | No |
| Wallet address | Address is assigned at wallet creation and returned by Circle | Same | Same | Per chain; EVM addresses are shared within a wallet set | Yes | No |
| Validate destination address | `POST /v1/w3s/transactions/validateAddress` | Same | Same | All supported chains | Yes (helper; local validation also enforced) | No |
| Create transfer | `POST /v1/w3s/developer/transactions/transfer` | Same, plus fresh entity-secret ciphertext | Same | USDC (token ID per chain) | Yes | No |
| Get transaction | `GET /v1/w3s/transactions/{id}` | Same | Same | — | Yes | No |
| List transactions | `GET /v1/w3s/transactions` | Same | Same | — | Yes (limited pagination) | No |
| Cancel transaction | `POST /v1/w3s/developer/transactions/{id}/cancel` | Same, best effort | Same; not supported on Arbitrum/Solana per docs | — | Yes (helper; not exposed as a customer route) | No |
| Gas Station | Console policy; no API field | Circle Wallets + activated policy; EVM requires SCA wallets | Same | EVM, Solana | Wallet creation uses SCA on EVM | No |
| Webhook subscription | `POST /v2/notifications/subscriptions` | Circle Wallets key | Same | — | Documented; managed in Console/API, not auto-created | No |
| Webhook signature key | `GET /v2/notifications/publicKey/{keyId}` | Circle Wallets key | Same | — | Yes (cached verification) | No |
| Webhook verification | ECDSA-SHA256 over raw body, `X-Circle-Signature` + `X-Circle-Key-Id` | Same | Same | — | Yes | No |

**Ownership decision.** DamFi uses **developer-controlled wallets** (EOA on Solana, SCA on EVM so Gas Station can sponsor gas).
Customer-controlled wallets are not used: DamFi must be able to execute approved withdrawals and operate treasury liquidity
without asking the customer to sign. The trade-off is custodial risk and full responsibility for the entity secret.

## B. Circle Mint

| Capability | Documented operation | Eligibility / credential | Environments | Assets / currencies | Implemented | Enabled here |
| --- | --- | --- | --- | --- | --- | --- |
| Business balances | `GET /v1/businessAccount/balances` | Approved Circle Mint business account (institutional only; KYB, jurisdiction review), `CIRCLE_MINT_API_KEY` | `api-sandbox.circle.com`, `api.circle.com` | USD, EUR, BTC, ETH, CIRBTC | Yes (admin read) | No |
| Wire bank account | `POST/GET /v1/businessAccount/banks/wires` | Same + banking details | Same | USD, EUR, MXN, SGD, BRL | Read/sync implemented | No |
| Wire instructions | `GET /v1/businessAccount/banks/wires/{id}/instructions` | Same | Same | USD, EUR | Yes (stored mirror) | No |
| Fiat deposits | `GET /v1/businessAccount/deposits` | Same | Same | USD, EUR | Yes (sync + exception queue) | No |
| Mint (wire -> USDC) | A settled fiat balance plus `POST /v1/businessAccount/transfers` to a verified address | Same + approved recipient address | Same | USD→USDC, EUR→EURC | Not automated; instructions only | No |
| Redemption (USDC -> fiat) | `POST /v1/businessAccount/payouts` | Same + verified bank account | Same | USDC→USD, EURC→EUR | Service exists; no UI; explicit flag required | No |
| Per-customer virtual accounts | **Not provided by Circle Mint.** Mint issues one virtual account per linked business bank account | — | — | — | Not implemented (does not exist) | No |
| Customer USD balances | Not a Circle Mint capability | — | — | — | Customer USD remains a DamFi ledger balance | N/A |

**Eligibility is not established.** Circle Mint is explicitly not available to individuals, requires business onboarding, and
per-country eligibility is handled during onboarding. No Damcospace Mint approval is recorded in this repository.

## C. Circle Payments Network (CPN)

| Capability | Documented operation | Eligibility / credential | Environments | Currencies / corridors | Implemented | Enabled here |
| --- | --- | --- | --- | --- | --- | --- |
| Fiat payouts | `POST /v1/cpn/quotes`, `POST /v1/cpn/payments`, onchain transaction submission | Manual CPN onboarding as an OFI/BFI; keys issued at onboarding; Circle Console keys are rejected | CPN sandbox/hub and production | Per-account `enabledRoutes`; NGN via NIBSS is documented | **No** — capability is reported unavailable | No |
| Payment webhooks | `/v2/cpn/notifications/subscriptions`, `/v2/cpn/notifications/publicKey/{id}` | CPN onboarding | Same | — | No | No |

**CPN is not included with a Circle Wallets account.** DamFi has not been onboarded, so no NGN payout route, quote route or
fake success exists. The UI states the requirement and keeps the feature unavailable.

## D. CCTP

| Capability | Documented operation | Eligibility | Implemented | Enabled here |
| --- | --- | --- | --- | --- |
| Cross-chain USDC/EURC burn-and-mint | Direct `TokenMessengerV2` contract calls plus the Iris attestation API; no "transfer for me" REST endpoint | Permissionless contracts; gas and chain-specific finality | **No** | No |

CCTP is not a conversion or fiat payout service. DamFi does not offer a cross-chain transfer product, so implementing CCTP
would add an unused, risk-bearing contract-call surface. The capability is reported as not implemented.

## E. Other Circle products

| Product | Relevance | Decision |
| --- | --- | --- |
| Circle Gateway | Unified cross-chain USDC balance; permissionless | Not required for the current product. Not implemented. |
| Circle Contracts | Deploy/interact with contracts | Not required. Not implemented. |
| StableFX | Institutional stablecoin FX | Not customer conversion. Not implemented. |
| USYC | Tokenized money-market fund for qualified investors (Reg S) | Not part of DamFi's product. Not implemented. |
| Digital Asset Accounts | Branded per-customer accounts with fiat on-ramps | Not applied for. Not implemented; would require a separate approval. |
| Paymaster | Users pay gas in USDC | Not used. Gas Station (where enabled) covers gas. |

## F. Credentials and environments (verified format)

| Item | Wallets | Mint |
| --- | --- | --- |
| Test host | `https://api.circle.com` | `https://api-sandbox.circle.com` |
| Production host | `https://api.circle.com` | `https://api.circle.com` |
| Key format | `TEST_API_KEY:ID:SECRET` / `LIVE_API_KEY:ID:SECRET` | `Bearer YOUR_API_KEY` (no Wallets prefix documented) |
| Entity secret | 64 hex chars; official SDK generates a fresh RSA-OAEP/SHA-256 ciphertext in the request body per mutation | Not used |
| Webhook auth | ECDSA-SHA256 signature, public key fetched by key id | Same v2 scheme |

## G. Account-specific limitations (this checkout)

1. Recovered Circle testnet credentials are present only in the gitignored local environment. The API key is **unrotated**,
   read-only verification has not passed, and every Circle mutation remains disabled.
2. No Circle account approval evidence exists for Damcospace. Wallet availability, Gas Station, Mint and CPN eligibility are
   **unverified**.
3. Wallet set creation, wallet creation, address retrieval, balances, transaction submission and webhook delivery have not
   been exercised against Circle. The dashboard and state machine are implemented but gated.
4. KYC is provided by **Noah hosted onboarding** where the deployment origin is HTTPS and Noah supports it. Provider status
   is authoritative; no online shortcut is offered.
5. Customer fiat receiving accounts are provided by **Noah**, subject to country/channel policy and provider approval. Circle
   Wallets does not provide them, and Mint's account is business-level only.
