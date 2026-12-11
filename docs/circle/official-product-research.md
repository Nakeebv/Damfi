# Circle Official Developer Documentation — Implementation-Grade Research Report

**Scope:** developers.circle.com, circle.com, and official Circle GitHub / Postman artifacts only.
**Research date:** 2026-12-10. **Method:** every page fetched from developers.circle.com with the Mintlify `.md` raw-text suffix; every endpoint/field cross-checked against Circle's published OpenAPI 3.x specs (`https://developers.circle.com/openapi/*.yaml`), which are the machine-readable source of truth behind the API reference.

## 0. Critical context you must know before reading

1. **The docs were restructured.** `developers.circle.com/w3s/...` (Programmable Wallets) now 404s. Everything moved to `developers.circle.com/wallets/...`, and "Programmable Wallets" is now **Circle Wallets** (products: *dev-controlled*, *user-controlled*, *modular*). `/w3s/` paths survive only inside REST paths (`/v1/w3s/...`) and in a handful of stale links inside OpenAPI descriptions.
2. **Webhooks moved to v2.** All products now share a v2 notification envelope and a v2 signature scheme (ECDSA_SHA_256). v1 (AWS SNS-based) is explicitly "legacy and being phased out."
3. **API key formats differ per product.** Wallets uses prefixed 3-part keys (`TEST_API_KEY:ID:SECRET`). Circle Mint docs show `Bearer YOUR_API_KEY` with no prefix. CPN keys are provisioned manually at onboarding. CCTP and Gateway need no key at all.
4. **Base hosts differ per product.** Wallets: one host for both environments. Circle Mint / Digital Asset Accounts: sandbox host + production host. CCTP: `iris-api-sandbox` / `iris-api`. Gateway: `gateway-api-testnet` / `gateway-api`.
5. **The entity secret is a request *body* field, not a header.** There is no "entity secret header." The field is `entitySecretCiphertext` in the JSON body.

---

# A. CIRCLE WALLETS (formerly Programmable Wallets)

Product home: https://developers.circle.com/wallets
Dev-controlled: https://developers.circle.com/wallets/dev-controlled

## A.1 Base URLs, API key format, transport

| Item | Verified value | Source |
|---|---|---|
| API host (testnet **and** mainnet) | `https://api.circle.com` | OpenAPI `servers` in `developer-controlled-wallets.yaml`, `configurations_1.yaml`, `configurations_2.yaml`; the key doc's own testnet curl uses this host |
| Separate sandbox host for Wallets? | **No.** Not documented. Environment is selected by which key you send, not by host. (Do not assume `api-sandbox.circle.com` works for `/v1/w3s/*`.) | https://developers.circle.com/api-reference/keys |
| Key format | `PREFIX:KEY_ID:SECRET` — all three segments required. Testnet prefix `TEST_API_KEY`, mainnet prefix `LIVE_API_KEY` | OpenAPI `securitySchemes.BearerAuth.bearerFormat: PREFIX:ID:SECRET`; https://developers.circle.com/api-reference/keys |
| Header | `Authorization: Bearer TEST_API_KEY:YOUR_KEY_ID:YOUR_SECRET` (or `LIVE_API_KEY:...`) | https://developers.circle.com/api-reference/keys |
| Encoding | **No base64, no HMAC, no signing.** The full key string is sent verbatim as a Bearer token. | same |
| Env var convention | `CIRCLE_API_KEY` holds the *full* key string for the environment you target | https://developers.circle.com/api-reference/keys |
| Content type | `application/json` | OpenAPI |
| Request tracing header | `X-Request-Id` (UUID; non-UUID is accepted but ignored by logging) | OpenAPI `parameters.XRequestId` |
| Auth failure body | `{"code":401,"message":"Malformed authorization. Are the credentials properly encoded?"}` | https://developers.circle.com/api-reference/keys |

Key **access levels** (Console → Keys → Create a key → API key): `Standard` = read/write to all APIs including newly introduced endpoints; `Restricted Access` = scoped to specific products (Webhooks, Wallets, Contracts, …) and permission level. Source: https://developers.circle.com/contracts/create-api-key (identical flow documented for Wallets).

Verification call:
```bash
curl https://api.circle.com/v1/w3s/wallets \
  -H "accept: application/json" \
  -H "authorization: Bearer <FULL_API_KEY>"
# => {"data":{"wallets":[]}}
```

## A.2 Entity secret / RSA public key flow

Sources:
- https://developers.circle.com/wallets/dev-controlled/entity-secret-management
- https://developers.circle.com/wallets/dev-controlled/register-entity-secret
- https://github.com/circlefin/w3s-entity-secret-sample-code
- OpenAPI `configurations_1.yaml` → `GET /v1/w3s/config/entity/publicKey`
- OpenAPI `developer-controlled-wallets.yaml` → `entitySecretCiphertext` schema description

**What the entity secret is:** a randomly generated **32-byte** private key, represented as a **64-character hex string**. It is scoped to your Circle *account*, not to an API key. Circle does not store it. One entity secret backs every wallet set in the account; multiple wallet sets are organizational, **not** a security boundary.

**Exact steps (documented):**
1. Get the RSA public key: `GET /v1/w3s/config/entity/publicKey` → `{"data":{"publicKey":"<PEM>"}}`. Public key is returned in **PEM** format.
2. Take the entity secret's 64-char hex, **decode to the 32 raw bytes** (do not encrypt the hex text).
3. Encrypt those 32 bytes with **RSA-OAEP**, using **SHA-256 for both the OAEP hash and the MGF1 hash**.
4. **Base64-encode** the ciphertext.
5. Send it as `entitySecretCiphertext` in the JSON **body** of every mutating dev-controlled request.
6. Re-encrypt for **every** request. "Each ciphertext is single-use. Encrypt the secret again for every request; reusing a ciphertext causes the request to be rejected." RSA-OAEP is randomized, so this is cheap and safe.

**Registration.** There is **no public documented REST endpoint** for registering the entity secret (it is absent from every published OpenAPI spec and from the API reference). Documented registration paths:
- **Circle Console configurator (recommended):** `https://console.circle.com/wallets/dev/configurator/entity-secret`
- **SDK helper:** `registerEntitySecretCiphertext({ apiKey, entitySecret, recoveryFileDownloadPath })` in `@circle-fin/developer-controlled-wallets` (Node) / `utils.register_entity_secret_ciphertext(...)` in `circle-developer-controlled-wallets` (Python).
- Manual ciphertext generation then paste into the configurator: https://github.com/circlefin/w3s-entity-secret-sample-code

**Recovery file.** Registration produces a one-time-download **recovery file**; it is the only mechanism to reset the entity secret in Console. It is itself the credential (no separate password). Rotation/reset invalidates the old recovery file and issues a new one.

**Official encryption code (Node, from the docs):**
```ts
import { constants, publicEncrypt } from "node:crypto";

function encryptEntitySecret(entitySecretHex: string, publicKeyPem: string): string {
  const secret = Buffer.from(entitySecretHex, "hex");
  if (secret.length !== 32) throw new Error("Entity secret must be 32 bytes");
  return publicEncrypt(
    { key: publicKeyPem, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" },
    secret,
  ).toString("base64");
}
```
> Node's `publicEncrypt` defaults OAEP to SHA-1; `oaepHash: "sha256"` is mandatory. Python: `PKCS1_OAEP.new(key, hashAlgo=SHA256)` (pycryptodome).

**SDK auto-encryption:** when you construct the SDK client with `{ apiKey, entitySecret }`, the SDK re-encrypts automatically before every call. If you call REST directly, you own that responsibility.

**Is the entity secret ever a header?** No. The only headers in the Wallets API are `Authorization`, `Content-Type`, `X-Request-Id`, and (inbound, for webhooks) `X-Circle-Signature` / `X-Circle-Key-Id`.

## A.3 Exact REST endpoints (method + path)

All paths are relative to `https://api.circle.com`. Verified against `openapi/developer-controlled-wallets.yaml` (commit `6ac6a1ee…`) and `openapi/configurations_1.yaml`.

### Wallet sets
| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/w3s/developer/walletSets` | Create wallet set (body: `entitySecretCiphertext`, `idempotencyKey`, `name`) |
| GET | `/v1/w3s/walletSets` | List wallet sets |
| GET | `/v1/w3s/walletSets/{id}` | Get wallet set |
| PUT | `/v1/w3s/developer/walletSets/{id}` | Update wallet set (rename; body: `name`) |

### Wallets
| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/w3s/developer/wallets` | Create wallets (single or batch) |
| GET | `/v1/w3s/wallets` | List wallets |
| GET | `/v1/w3s/wallets/{id}` | Get wallet |
| PUT | `/v1/w3s/wallets/{id}` | Update wallet metadata |
| GET | `/v1/w3s/developer/wallets/balances` | List wallets **with** balances |
| GET | `/v1/w3s/wallets/{id}/balances` | Token balances for one wallet |
| GET | `/v1/w3s/wallets/{id}/nfts` | NFTs for one wallet |
| PUT | `/v1/w3s/developer/wallets/derive` | Derive wallet by address (same address on another chain) |
| PUT | `/v1/w3s/developer/wallets/{id}/blockchains/{blockchain}` | Derive a wallet onto another blockchain |

### Transactions
| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/w3s/developer/transactions/transfer` | Create transfer (send tokens) |
| POST | `/v1/w3s/developer/transactions/contractExecution` | Create contract execution |
| POST | `/v1/w3s/developer/transactions/walletUpgrade` | Create SCA wallet upgrade |
| GET | `/v1/w3s/transactions` | List transactions |
| GET | `/v1/w3s/transactions/{id}` | Get transaction |
| GET | `/v1/w3s/transactions/lowestNonceTransaction` | Lowest-nonce pending tx for a wallet |
| POST | `/v1/w3s/developer/transactions/{id}/cancel` | Cancel (best-effort) |
| POST | `/v1/w3s/developer/transactions/{id}/accelerate` | Accelerate (replace-by-fee style) |
| POST | `/v1/w3s/transactions/transfer/estimateFee` | Estimate transfer gas |
| POST | `/v1/w3s/transactions/contractExecution/estimateFee` | Estimate contract-execution gas |
| GET | `/v1/w3s/developer/transactions/feeParameters` | Current fee parameters for a chain |
| POST | `/v1/w3s/transactions/validateAddress` | Validate an address for token+chain |

### Signing (bring-your-own broadcast)
`POST /v1/w3s/developer/sign/message` · `POST /v1/w3s/developer/sign/typedData` · `POST /v1/w3s/developer/sign/transaction` · `POST /v1/w3s/developer/sign/delegateAction`

### Tokens / config / faucet
| Method | Path | Purpose |
|---|---|---|
| GET | `/v1/w3s/tokens/{id}` | Get token details by token ID |
| GET | `/v1/w3s/config/entity/publicKey` | Entity RSA public key |
| GET | `/v1/w3s/config/entity` | Entity config (app ID) |
| GET/POST/PUT | `/v1/w3s/config/entity/monitoredTokens` | List/add/replace monitored tokens |
| PUT | `/v1/w3s/config/entity/monitoredTokens/scope` | `SELECTED` vs `MONITOR_ALL` |
| POST | `/v1/w3s/config/entity/monitoredTokens/delete` | Remove monitored tokens |
| POST | `/v1/faucet/drips` | Request testnet tokens |

### Webhook subscriptions (v2)
`POST /v2/notifications/subscriptions` · `GET /v2/notifications/subscriptions` · `GET|PATCH|DELETE /v2/notifications/subscriptions/{id}` · `GET /v2/notifications/publicKey/{id}` · `GET /ping`

### What does **not** exist (explicit negatives)
- **No "generate address" endpoint.** A wallet's `address` is assigned at creation and returned in the create response. EVM addresses can be replicated to other chains with the *derive* endpoints. Solana/Aptos have no derive.
- **No "list supported tokens" or "list supported chains" endpoint.** Chains and token IDs are published as static tables (A.5). The only token lookup is `GET /v1/w3s/tokens/{id}`.
- **No contact / address-book API in Circle Wallets.** (Address books live in Circle Mint — `POST /v1/addressBook/recipients` — and in CPN.) Sending requires only `destinationAddress`; there is no allowlist step in Wallets.
- **No fee-estimate endpoint for NFTs specifically**; NFT transfers use the same transfer endpoint with `nftTokenIds`.

## A.4 Request/response schemas — exact field names

### Create wallet set — `POST /v1/w3s/developer/walletSets`
Required: `entitySecretCiphertext` (string, byte), `idempotencyKey` (UUID v4). Optional: `name`.
```json
{ "idempotencyKey": "<uuid-v4>", "name": "Wallet Set 1", "entitySecretCiphertext": "<base64>" }
```
Response `201`: `{"data":{"walletSet":{"id","name","custodyType","createDate","updateDate"}}}` (`custodyType` = `DEVELOPER` | `ENDUSER`).

### Create wallets — `POST /v1/w3s/developer/wallets`
Required: `blockchains` (array), `entitySecretCiphertext`, `walletSetId` (UUID), `idempotencyKey` (UUID v4).
Optional: `accountType` (`SCA`|`EOA`, default `EOA`), `count` (1–**200**), `metadata[]` (`{name, refId}`; length must equal `count`), `scaConfiguration.scaCore`.
```json
{
  "idempotencyKey": "<uuid-v4>",
  "walletSetId": "<uuid>",
  "blockchains": ["BASE-SEPOLIA"],
  "accountType": "EOA",
  "count": 1,
  "metadata": [{ "name": "user-123", "refId": "user-123" }],
  "entitySecretCiphertext": "<base64>"
}
```
Response: `{"data":{"wallets":[{"id","address","blockchain","walletSetId","custodyType","accountType","state","scaCore"?,"name"?,"refId"?,"initialPublicKey"?,"createDate","updateDate"}]}}`
`state` ∈ `LIVE` | `FROZEN`.

**Idempotency key field name:** it is `idempotencyKey`, in the **JSON body** (not an `Idempotency-Key` header). UUID v4 required. "If the same key is reused, it will be treated as the same request and the original response will be returned."

### Create transfer — `POST /v1/w3s/developer/transactions/transfer`
Spec-required: `destinationAddress`, `entitySecretCiphertext`, `idempotencyKey`. The `amounts` field is *described* as required for a transfer ("At least one element is required") but is not listed in the `required` array — treat it as required in practice.

| Field | Type | Notes (verbatim semantics) |
|---|---|---|
| `idempotencyKey` | string uuid | UUID v4 |
| `entitySecretCiphertext` | string byte | base64 RSA-OAEP ciphertext, fresh per request |
| `destinationAddress` | string | recipient address |
| `amounts` | string[] | **decimal strings in whole token units**, e.g. `["1.5"]` = 1.5 USDC — *not* base units. ERC-721 must be `["1"]` |
| `tokenId` | string uuid | mutually exclusive with `tokenAddress` |
| `tokenAddress` | string | empty for native tokens; excludes `tokenId` |
| `blockchain` | enum | required when `walletAddress` or `tokenAddress` given |
| `walletId` | string uuid | xor `walletAddress`+`blockchain` |
| `walletAddress` | string | with `blockchain` |
| `feeLevel` | `LOW`\|`MEDIUM`\|`HIGH` | cannot combine with `gasPrice`/`priorityFee`/`maxFee` |
| `gasLimit` | string | required if `feeLevel` absent; with `feeLevel` it overrides the estimate (EOA only) |
| `gasPrice` | string (gwei) | non-EIP-1559 chains; requires `gasLimit` |
| `maxFee` | string (gwei) | EIP-1559; requires `priorityFee` + `gasLimit` |
| `priorityFee` | string (gwei) | EIP-1559 tip |
| `refId` | string | your reference |
| `nftTokenIds` | string[] | length must match `amounts`; batch only for ERC-1155 |

Response `201`: `{"data":{"id":"<uuid>","state":"INITIATED"}}` — note it returns **only id + state**; you must poll `GET /v1/w3s/transactions/{id}` or consume webhooks for `txHash`, fees, etc.

### Get/list transactions — response `Transaction` object (key fields)
`id`, `blockchain`, `tokenId`, `walletId`, `sourceAddress`, `destinationAddress`, `amounts[]`, `amountInUSD`, `operation` (`TRANSFER`|`CONTRACT_EXECUTION`|`CONTRACT_DEPLOYMENT`), `transactionType` (`INBOUND`|`OUTBOUND`), `state`, `txHash`, `blockHash`, `blockHeight`, `firstConfirmDate`, `networkFee`, `networkFeeInUSD`, `estimatedFee{gasLimit,gasPrice,maxFee,priorityFee,baseFee,networkFee,networkFeeRaw,l1Fee}`, `feeLevel`, `refId`, `contractAddress`, `abiFunctionSignature`, `abiParameters`, `nfts`, `custodyType`, `userId`, `errorReason`, `errorDetails`, `createDate`, `updateDate`, plus `transactionScreeningEvaluation` (Compliance Engine only).

`GET /v1/w3s/transactions` query params: `blockchain`, `custodyType`, `destinationAddress`, `refId`, `operation`, `state`, `txHash`, `txType`, `walletIds` (comma-separated), `from`, `to`, `pageBefore`, `pageAfter`, `pageSize` (1–50, default 10), `order` (`ASC`|`DESC`, default `DESC`), `includeAll` (bool; include non-monitored tokens), `X-Request-Id`.

### Balances — `GET /v1/w3s/wallets/{id}/balances`
`{"data":{"tokenBalances":[{"amount":"6.62607015","token":{"id","name","symbol","standard","blockchain","decimals","isNative","tokenAddress","createDate","updateDate"},"updateDate","updateBlockHeight"?}]}}`
`amount` is a decimal **string** in whole token units. `updateBlockHeight` = block height (Solana: slot) of last successful refresh; `0` if unknown; omitted if unavailable.

### Estimate fee — `POST /v1/w3s/transactions/transfer/estimateFee`
Request: `amounts`, `destinationAddress` (required); `walletId` xor `sourceAddress`+`blockchain`; `tokenId` xor `tokenAddress`+`blockchain`; `nftTokenIds`.
Response: `{"data":{"low":{...},"medium":{...},"high":{...},"callGasLimit"?,"verificationGasLimit"?,"preVerificationGas"?}}` where each level is a `TransactionFee` (`gasLimit`, `gasPrice`, `maxFee`, `priorityFee`, `baseFee`, `networkFee`, `networkFeeRaw`, `l1Fee`).

### Cancel / accelerate
Both take only `{ "idempotencyKey": "<uuid-v4>", "entitySecretCiphertext": "<base64>" }`. Both are best-effort; cancel "won't be effective if the original transaction has already been processed by the blockchain"; accelerate incurs additional gas. Not supported on Arbitrum or Solana (documented limitation).

### Get fee parameters — `GET /v1/w3s/developer/transactions/feeParameters?blockchain=…&accountType=…`
Response: `{gasPrice, maxFee, priorityFee, baseFee}`.

## A.5 Supported blockchains and token IDs

**Chain codes (exact enum, mainnet / testnet):**

| Chain | Mainnet | Testnet |
|---|---|---|
| Ethereum | `ETH` | `ETH-SEPOLIA` |
| Avalanche | `AVAX` | `AVAX-FUJI` |
| Polygon PoS | `MATIC` | `MATIC-AMOY` |
| Solana | `SOL` | `SOL-DEVNET` |
| Arbitrum | `ARB` | `ARB-SEPOLIA` |
| NEAR | `NEAR` | `NEAR-TESTNET` |
| Unichain | `UNI` | `UNI-SEPOLIA` |
| Base | `BASE` | `BASE-SEPOLIA` |
| Optimism | `OP` | `OP-SEPOLIA` |
| Aptos | `APTOS` | `APTOS-TESTNET` |
| Arc | `ARC` | `ARC-TESTNET` |
| Monad | `MONAD` | `MONAD-TESTNET` |
| Other EVM | `EVM` | `EVM-TESTNET` |

Naming rule: mainnet uppercase ticker; testnet = `-SEPOLIA` / `-FUJI` / `-AMOY` / `-DEVNET` / `-TESTNET`. Polygon's **chain code is still `MATIC`** even though its native token is `POL` (the native token ID table lists `POL`). `EVM`/`EVM-TESTNET` are signing-only (you broadcast yourself); NEAR is signing-only; Solana/Aptos have no SCA and no contract execution.
Source: https://developers.circle.com/wallets/supported-blockchains and the `Blockchain` enum in the OpenAPI spec.

**USDC token IDs (mainnet / testnet):**

| Chain | Mainnet token ID | Testnet token ID |
|---|---|---|
| Ethereum | `b037d751-fb22-5f0d-bae6-47373e7ae3e3` | `5797fbd6-3795-519d-84ca-ec4c5f80c3b1` (Sepolia) |
| Base | `aa7bb533-aeb8-535c-bd65-354aed91ea3d` | `bdf128b4-827b-5267-8f9e-243694989b5f` (Base Sepolia) |
| Polygon PoS | `db6905b9-8bcd-5537-8b08-f5548bdf7925` | `36b6931a-873a-56a8-8a27-b706b17104ee` (Amoy) |
| Arbitrum | `c87ffcb4-e2cf-5e67-84c6-388c965d2a66` | `4b8daacc-5f47-5909-a3ba-30d171ebad98` |
| Optimism | `63ca9c9c-2f6d-594f-9070-ff2a4042be3a` | `20749a68-e55b-57d3-8359-195543efc2d4` |
| Avalanche | `7efdfdbf-1799-5089-a588-31beb97ba755` | `ff47a560-9795-5b7c-adfc-8f47dad9e06a` |
| Solana | `33ca4ef6-2500-5d79-82bf-e3036139cc29` | `8fb3cadb-0ef4-573d-8fcd-e194f961c728` |
| Unichain | `643096e8-e4c5-5ee7-a5d5-38c80fdc3f3b` | `13ef30cd-309b-5c41-98cc-0fd68c4c8c44` |
| Aptos | `298eebe2-3131-5183-b528-f925f70848d0` | `e3cbdafc-42c3-58cc-ae4c-b31dbb10354c` |
| Arc | `5677d668-490d-51d3-82c7-b2b8313df2f4` | `ef87c8c3-85de-598a-af50-c5135eecfa74` |
| Monad | `95401815-48ec-59eb-a06c-8fd1a8e82a8f` | `17fe0589-b511-546c-9eff-84087524f47e` |

**EURC token IDs — only 4 mainnet chains:** Ethereum `df63715d-ad2e-50ae-a183-f677905aafc6`, Base `9e1530d7-6961-5b5d-8434-f9ad12055294`, Avalanche `0a6f40c3-3952-5033-b08e-da5bf01c905f`, Solana `c20b5a23-408c-518d-8add-0d0857c8666e`. Testnet: Ethereum Sepolia `c22b378a-843a-59b6-aaf5-bcba622729e6`, Base Sepolia `5b1ba740-7bb7-5695-bd2b-09243ce0f079`, Avalanche Fuji `9a930659-ee2a-5127-b5e7-365a14d1f7b3`, Solana Devnet `6d0dbfb0-faee-5f0d-b60b-0fd5cd8430e5`, Arc Testnet `4ea52a96-e6ae-56dc-8336-385bb238755f`.

Native token IDs (examples): ETH on Ethereum `b18e71aa-c9a9-5f58-a02c-21b2f9e349e1`, ETH on Base `5b5a3157-72da-5e34-a9f0-806296910b7e`, POL on Polygon `ab91b710-3322-50b9-8a55-4bff56cd4c16`, SOL `6b141f45-ff18-526a-8d1d-dd964788d05c`, USDC-as-native on Arc `a912defc-9f51-5e87-a884-5937000a3a36`.
Full tables: https://developers.circle.com/wallets/tokens

> Arc nuance: Arc uses USDC as its **native gas token**, so an Arc wallet's USDC appears twice (native + ERC-20) but is one balance.

**Monitored tokens:** default scope is `MONITOR_ALL`; adding a token flips scope to `SELECTED`. Pass `includeAll=true` on balances/NFTs/transactions to temporarily see everything.

## A.6 Webhooks

Sources: https://developers.circle.com/api-reference/webhooks · /api-reference/webhook-endpoints · /api-reference/verify-webhook-signatures · OpenAPI `configurations_2.yaml`

**Envelope (v2, `version` always `2`):**

| Field | Type | Meaning |
|---|---|---|
| `subscriptionId` | UUID | which subscription produced it |
| `notificationId` | UUID | **stable across retries — dedupe on this** |
| `notificationType` | string | the event type |
| `notification` | object | resource snapshot |
| `timestamp` | ISO-8601 | |
| `version` | int | `2` |

**Exact `notificationType` strings (complete enum):**
```
*                            transactions.*                transactions.inbound
transactions.outbound        challenges.*                  challenges.accelerateTransaction
challenges.cancelTransaction challenges.changePin           challenges.contractExecution
challenges.createTransaction challenges.createWallet        challenges.initialize
challenges.restorePin        challenges.setPin             challenges.setSecurityQuestions
contracts.*                  contracts.eventLog            modularWallet.*
modularWallet.userOperation  modularWallet.inboundTransfer modularWallet.outboundTransfer
travelRule.*                 travelRule.statusUpdate       travelRule.deny
travelRule.approve           rampSession.*                 rampSession.completed
rampSession.depositReceived  rampSession.expired           rampSession.failed
rampSession.kycApproved      rampSession.kycRejected      rampSession.kycSubmitted
```
**There is no `wallets.created` event and no `transactions.created` / `transactions.updated` event.** Wallet creation and transaction creation are synchronous API responses; the only transaction events are `transactions.inbound` and `transactions.outbound` (each fired on state change — `CONFIRMED`, `COMPLETE`, and for outbound also failure states).

**Subscription setup — API (v2):**
```bash
curl -X POST https://api.circle.com/v2/notifications/subscriptions \
  -H "Authorization: Bearer $CIRCLE_API_KEY" -H "Content-Type: application/json" \
  -d '{"endpoint":"https://your-app.example.com/webhooks","notificationTypes":["*"]}'
# => data: {id, name, endpoint, enabled, createDate, updateDate, notificationTypes, restricted}
```
- `notificationTypes` omitted, or containing `*`, ⇒ **unrestricted** (`restricted:false`).
- A specific set ⇒ **restricted:true**; category wildcards (`transactions.*`) also allowed.
- `PATCH /v2/notifications/subscriptions/{id}` body requires `name` **and** `enabled` (both required).
- `DELETE` returns `204` with empty body.
- Console alternative: webhook subscriptions can also be managed in Circle Console → Webhooks, and delivery attempts/payloads/resends are visible in **Webhook Logs** (Console for Wallets/Contracts, CPN Console for CPN).

**Endpoint requirements:** public HTTPS; must answer **both `HEAD` and `POST`** (HEAD is used to validate the URL on create/update); `POST` must return **2XX** or Circle retries.

**Source-IP allowlist** (Wallets/Contracts/Mint/Gateway/DAA share infrastructure):
- Production: `54.243.112.156`, `100.24.191.35`, `54.165.52.248`, `54.87.106.46`
- Sandbox: `54.164.76.166`, `52.22.92.44`, `54.208.178.230`, `44.214.174.25`

**Delivery semantics:** at-least-once; retries on non-2XX; **no ordering guarantee** ("CONFIRMED then COMPLETE can arrive in a different order than the state changes occurred"); handler must be idempotent and dedupe on `notificationId` (v1: `MessageId`).

## A.7 Transaction state machine

Source: https://developers.circle.com/api-reference/wallets/transaction-states-and-errors

| State | Meaning | Terminal |
|---|---|---|
| `INITIATED` | initiated | no |
| `QUEUED` | in processing queue | no |
| `CLEARED` | passed initial checks + risk screening | no |
| `SENT` | seen in mempool, tx hash assigned | no |
| `STUCK` | sent but not includable in a block | no |
| `CONFIRMED` | identified in a mined block | no |
| `COMPLETE` | success | **yes** |
| `CANCELLED` | cancelled; re-initiate to retry | **yes** |
| `FAILED` | failed; read `errorReason`/`errorDetails` | **yes** |
| `DENIED` | platform denied | **yes** |

Transitions: `INITIATED→QUEUED→CLEARED→SENT→CONFIRMED→COMPLETE`; `SENT→COMPLETE` on instant-finality chains (Arc skips `CONFIRMED`); `SENT→STUCK→SENT` (accelerate); `INITIATED|QUEUED|SENT→CANCELLED`; `SENT|STUCK→FAILED`; `CLEARED→DENIED`.
Cancellable in `INITIATED`/`QUEUED`/`SENT`; accelerable in `SENT`/`STUCK`.
`CONFIRMED` **may be omitted or arrive after `COMPLETE`** — treat both as inclusion signals only.

**Deposit (INBOUND) fields:** `transactionType:"INBOUND"`, `txHash`, `amounts[]` (decimal strings), `tokenId`, `sourceAddress` (external sender), `destinationAddress` (your wallet), `blockchain`, `walletId`, `state`, `blockHeight`, `firstConfirmDate`, `amountInUSD` (when a rate exists and exactly one amount), `outboundTransactionId` (when the deposit came from a Circle-initiated tx), `userOpHash` (SCA).
The webhook `TransactionNotification` is **deliberately smaller** than the REST `Transaction` — "Call `GET /transactions/{id}` to retrieve fields omitted from this notification." Its required keys are: `id, amounts, blockchain, createDate, errorReason, errorDetails, nftTokenIds, state, tokenId, transactionType, updateDate, walletId`; plus optional `amountInUSD, contractAddress, destinationAddress, networkFee, networkFeeInUSD, outboundTransactionId, refId, sourceAddress, txHash, userId, userOpHash`.

**Finality:** Circle gates `COMPLETE` on its own confirmation policy per chain — https://developers.circle.com/wallets/blockchain-confirmations. (Per-chain confirmation counts are on that page rather than in the OpenAPI enums.)

**`errorReason` enum (on FAILED):** `ESTIMATION_ERROR`, `INSUFFICIENT_NATIVE_TOKEN`, `ABI_SIGNATURE_PARAMS_MISMATCH`, `FEE_EXCEEDS_MAX_ALLOWANCE`, `QUERY_NFT_METADATA_ERROR`, `GAS_LIMIT_TOO_LOW`, `TRANSACTION_UNDER_PRICE`, `FAILED_ON_CHAIN`, `FAILED_REORG`, `INTERNAL_ERROR`, `PAYMASTER_POLICY_NOT_ACTIVATED`, `PAYMASTER_POLICY_EXCEED_MAX_DAILY_TRANSACTIONS`, `PAYMASTER_POLICY_EXCEED_MAX_SPEND_USD_PER_TX`, `PAYMASTER_POLICY_EXCEED_MAX_SPEND_USD_DAILY`, `PAYMASTER_POLICY_EXCEED_MAX_NATIVE_TOKEN_DAILY`, `PAYMASTER_POLICY_SENDER_IN_BLOCKLIST`, `PAYMASTER_ENTITY_RESTRICTION`, `SOLANA_ATA_NOT_FOUND`.
`ESTIMATION_ERROR` carries a human `errorDetails` such as `ERC20: transfer amount exceeds balance`, `ERC20: transfer amount exceeds allowance`, `Blacklistable: account is blacklisted`, `AA95 out of gas`, `Nonce already used`.

**Challenge states** (user-controlled only): `PENDING`, `IN_PROGRESS`, `COMPLETED`, `FAILED`, `EXPIRED`.

## A.8 Gas Station

Sources: https://developers.circle.com/wallets/gas-station · /wallets/gas-station/policy-management · /wallets/gas-station/billing · /wallets/gas-station/contract-addresses

- **What:** Circle sponsors on-chain gas so end users never hold native tokens. EVM = Circle-deployed **ERC-4337 paymaster**; Solana = Circle **fee-payer** wallets. Sponsored gas is billed to **your credit card**.
- **Enablement:** create + **Activate** a **policy** in the Console (toggle to mainnet, Gas Station section). One policy per network; one *default* policy per network sponsors everything on that chain (including wallet creation and contract execution). **No policy ID is passed in transaction requests** — "Gas Station auto-sponsors after Policy is set"; Circle sponsors if the tx meets your configuration.
- **API fields:** there is no Gas Station-specific field. You send a normal transfer/contract-execution from an **SCA** wallet (`"accountType":"SCA"`, ERC-4337-compliant) and Circle sponsors it. Failures surface as the `PAYMASTER_*` `errorReason` values above.
- **Policy knobs:** per-tx USD cap, daily USD cap, daily native-token cap, daily transaction count, sender blocklist.
- **Billing:** 5% processing fee; invoiced on the 1st of the month **or** when accrued sponsorship reaches **$100**; payment due within **7 days** or all policies pause.
- **Supported:** Aptos, Arbitrum, Arc, Avalanche, Base, Ethereum, Monad, Optimism, Polygon, Solana, Unichain (mainnet + testnet each).
- **Not the same as Paymaster:** Circle Paymaster is a permissionless ERC-4337 contract where the *user* pays gas in USDC (10% fee), no Circle account needed, works with any 4337 wallet.

## A.9 Permissions, rate limits, idempotency, pagination

- **Permissions:** API key access level (`Standard` vs `Restricted Access` scoped per product) is the only documented scoping mechanism. There are no OAuth scopes and no per-endpoint role list for Wallets. Console user roles/approvals exist for Mint (see B). The entity secret is a second, independent authorizer for dev-controlled mutations.
- **Rate limits** (https://developers.circle.com/api-reference/wallets/rate-limits): default **GET 20 rps**, **POST 5 rps**; **10 rps** for `POST /v1/w3s/developer/wallets`, `PUT /v1/w3s/developer/wallets/{id}/blockchains/{blockchain}`, both `estimateFee` endpoints, `POST /v1/w3s/users/token`, `POST /v1/w3s/user/sign/{transaction,message,typedData}`, `POST /v1/w3s/developer/sign/{transaction,message,typedData}`, `POST /v1/w3s/developer/sign/delegateAction`. Exceeding ⇒ **HTTP 429**.
- **Idempotency** (https://developers.circle.com/api-reference/idempotent-requests): `idempotencyKey` in body, **UUID v4**, required on every mutating create; same key ⇒ original response replayed, no re-execution. Also `X-Request-Id` for tracing (UUID, else ignored by logs).
- **Pagination:** `pageBefore` / `pageAfter` (UUID cursors) + `pageSize` (**1–50**, default 10) + `order` (`ASC`|`DESC`, default `DESC`). The response **`Link` header** carries `self`, `first`, `next`, `prev` (`next` omitted on last page). Documented instruction: "form calls with Link header values instead of constructing your own URLs." The agent-facing index also warns to keep paging until no next cursor is returned.
- **Throughput:** per-wallet queue limits are documented at https://developers.circle.com/wallets/transaction-limits-and-optimizations (stuck-tx guidance there too).

---

# B. CIRCLE MINT

Sources: https://developers.circle.com/circle-mint · /circle-mint/concepts/how-minting-works · /circle-mint/quickstarts/getting-started · /circle-mint/quickstarts/mint-and-redeem · /circle-mint/references/supported-chains-and-currencies · https://www.circle.com/circle-mint · OpenAPI `account.yaml`, `general.yaml`

## B.1 Eligibility and what the account provides

- **Institutional only.** "Circle Mint is for institutional customers minting USDC, EURC, and cirBTC… **Circle Mint is not available to individuals**." Typical users: exchanges, institutional traders, wallet providers, banks, consumer-app companies. Offered to "registered distributors in specific regions" who mint/distribute at scale; "not offered to retail consumers or those minting USDC for personal use." (https://www.circle.com/circle-mint#mint-eligibility)
- **KYB/checks:** background checks, ID verification, KYC, sanctions screening. Processing "can vary from one day to a week or more."
- **Jurisdictions:** stablecoins are mintable/redeemable in **185+ countries**; the exact eligible-country list is **not published in developer docs** — it is handled at onboarding (gated). French and Singapore customers get extra recipient-address verification requirements before outbound transfers.
- **What you get:** a business account with (a) `available` / `unsettled` balances by fiat currency code, (b) linked bank accounts with **wire instructions** (Fedwire/SWIFT/RTP/SPEI/SEPA/CHATS/book transfer), (c) mint (fiat → USDC/EURC, credited 1:1), (d) redeem (USDC/EURC → fiat payout), (e) on-chain send/receive, (f) a **primary wallet** identified by `masterWalletId` (read from `GET /v1/configuration`), (g) one **deposit address per blockchain**, (h) an allowlisted recipient-address book.
- **Custody:** USDC/EURC held via Circle LLC are custodied at **Circle National Trust** (federally chartered trust bank, qualified custodian), structured to be bankruptcy-remote (per circle.com).
- **Circle Match** add-on for eligible Mint customers: 30-minute batch auction that sets one uniform clearing fee in bps (mint side earns a rebate, redeem side caps its fee). API + WebSocket + UI.

## B.2 Exact endpoints and auth

| Environment | Host | Console |
|---|---|---|
| Sandbox | `https://api-sandbox.circle.com` | `https://app-sandbox.circle.com` |
| Production | `https://api.circle.com` | `https://app.circle.com` |

**Auth:** `Authorization: Bearer YOUR_API_KEY` — **no prefix segments documented** (this is materially different from Wallets' `TEST_API_KEY:ID:SECRET`). Keys are created in the Mint Console (max **10 keys per environment**), optional **IP allowlist**, and **mTLS is mandatory for EU MiCA entities** (optional for others). Env var used in all docs: `CIRCLE_API_KEY` / `YOUR_API_KEY`.

| Operation | Method + path |
|---|---|
| Ping (no auth) | `GET /ping` → `{"message":"pong"}` |
| Config / master wallet | `GET /v1/configuration` |
| Balances | `GET /v1/businessAccount/balances` → `{available[], unsettled[]}` |
| Create wire bank account | `POST /v1/businessAccount/banks/wires` |
| List / get wire bank accounts | `GET /v1/businessAccount/banks/wires`, `GET /v1/businessAccount/banks/wires/{id}` |
| **Wire instructions (deposit)** | `GET /v1/businessAccount/banks/wires/{id}/instructions` |
| Wire routing info / prefs | `GET /v1/businessAccount/banks/wires/{fiatAccountId}/routingInfo`, `PUT .../routingPreferences` |
| PIX / CUBIX bank accounts | `POST|GET /v1/businessAccount/banks/pix`, `.../cubix` (+ `/{id}/instructions`) |
| Fiat deposits | `GET /v1/businessAccount/deposits`, `GET /v1/businessAccount/deposits/{id}` |
| **Mint → on-chain (transfer)** | `POST /v1/businessAccount/transfers` |
| List / get transfers | `GET /v1/businessAccount/transfers`, `GET /v1/businessAccount/transfers/{id}` |
| **Redeem (payout to bank)** | `POST /v1/businessAccount/payouts` |
| List / get payouts | `GET /v1/businessAccount/payouts`, `GET /v1/businessAccount/payouts/{id}` |
| Redemption fee calcs | `GET /v1/fees/redemption/dailyReports` |
| Deposit addresses | `POST|GET /v1/businessAccount/wallets/addresses/deposit` |
| Recipient addresses (allowlist) | `POST|GET /v1/businessAccount/wallets/addresses/recipient`, `DELETE .../{id}` |
| Recipient VASPs | `GET /v1/businessAccount/wallets/addresses/vasps` |
| Associated accounts | `GET /v1/businessAccount/associatedAccounts` |
| Mock wire (sandbox) | `POST /v1/mocks/payments/wire` |
| Reports | `POST|GET /v1/reports`, `GET /v1/reports/{id}`, `GET /v1/reports/{id}/content` |
| Legacy webhook subs (v1/SNS) | `POST|GET /v1/notifications/subscriptions`, `DELETE /v1/notifications/subscriptions/{id}` |
| v2 webhook subs / pubkey | `POST|GET /v2/notifications/subscriptions`, `GET /v2/notifications/publicKey/{id}` |
| Stablecoins list / address statuses | `GET /v1/stablecoins`, `GET /v1/stablecoins/address-statuses` |

**Mint is a transfer, not a special endpoint.** Fiat arrives → balance credited 1:1 → you push USDC on-chain with `POST /v1/businessAccount/transfers`:
```json
{ "idempotencyKey":"<uuid-v4>",
  "destination": { "type":"verified_blockchain", "addressId":"cfa01bb0-…" },
  "amount": { "currency":"USD", "amount":"25.00" } }
```
**Redeem is a payout:**
```json
{ "idempotencyKey":"<uuid-v4>",
  "destination": { "type":"wire", "id":"9d1fa351-…" },
  "amount": { "currency":"USD", "amount":"75.00" } }
```
Recipient addresses start in `status:"pending"` and **must be approved by an administrator in the Mint Console** before a transfer will succeed (otherwise `code 2 / API parameter invalid`).

**"Mint and Custody" API** also exposes sub-accounts (`/v1/accounts` family), custody account groups, cross-currency, reserve management, credit, and Digital Asset-Backed Borrowing — these are separate product surfaces under the same host.

## B.3 Virtual accounts / per-customer account numbers — explicit answer

**Denied for Circle Mint.** Circle Mint provides **one Virtual Account Number (VAN) per linked external bank account that *you* (the business) control** — not per end customer. Docs: "Each linked bank account receives a unique Virtual Account Number (VAN). When you wire funds to Circle using the VAN, Circle attributes the deposit to your account without requiring a tracking reference." Availability depends on the settlement bank: `virtualAccountEnabled: true|false` on the wire bank account; when `true` the VAN is returned in `beneficiaryBank.accountNumber`; when `false` you must put `trackingRef` in the wire memo so Circle can match the deposit.

**Per-customer accounts exist, but in a different product:** **Digital Asset Accounts** — "Each customer gets a dedicated account with fiat on-ramps, crypto transfers, and real-time balance visibility" (https://developers.circle.com/digital-asset-accounts). That is the product to use if you need per-end-customer balances/accounts, not Circle Mint.

## B.4 Currencies, rails, fees, settlement

- **Currencies:** `USD` (⇒ USDC), `EUR` (⇒ EURC), `CIRBTC` (⇒ cirBTC). Balances are returned keyed by **fiat** currency code, so a USDC balance appears as `currency: "USD"`.
- **USDC chains (API chain codes):** ALGO, APTOS, ARB, ARC, AVAX, BASE, CELO, CODEX, CRONOS, EDGE, ETH, HBAR, HYPEREVM, INJECTIVE, INK, LINEA, MONAD, MORPH, NEAR, NOBLE, OP, PHAROS, PLASMA, PLUME, PAH, POLY, SEI, SOL, SONIC, STRK, XLM, SUI, UNI, WORLDCHAIN, XLAYER, XDC, XRP, ZKS.
- **EURC chains:** ARC, AVAX, BASE, CRONOS, ETH, INK, PLASMA, SOL, XLM, WORLDCHAIN.
- **cirBTC chains:** ARC, ETH.
- **Rails:** Fedwire, SWIFT, RTP, SPEI, SEPA (instant-first, fallback to regular), CHATS, book transfers with Circle settlement partners, plus CUBIX (BR) and PIX (BR). Rail availability depends on region + currency.
- **Settlement:** domestic wires before daily cutoff = **same business day**; real-time rails = **seconds** (subject to network hours/limits); international wires = **1–3 business days**; **payouts typically settle next business day**; sandbox mock wires batch up to **15 minutes**. Returned wires are credited back to your Mint balance.
- **Fees:** Circle does **not** publish a numeric mint/redeem fee schedule in developer docs. What *is* documented: (a) `GET /v1/fees/redemption/dailyReports` returns daily redemption fee calculations incl. surcharges; (b) Circle Match sets a **uniform clearing fee in basis points** per auction, with a mint-side **rebate** and a redeem-side **fee cap**. Any per-contract pricing is commercial/gated — ask your Circle account team.
- **Network fees:** Circle covers gas for outbound stablecoin transfers "in most cases"; you don't pre-fund native tokens.
- **Travel Rule:** transfers ≥ **$3,000** on supported chains require originator identity; business-account transfers use your company identity on file; third-party payouts must include the originator's name + address or the transfer fails.

---

# C. CIRCLE PAYMENTS NETWORK (CPN)

Sources: https://developers.circle.com/cpn · /cpn/concepts/api/api-integration · /cpn/references/compliance/supported-countries · /cpn/references/payments/supported-payment-methods · /cpn/concepts/environments/mainnet-vs-testnet · https://www.circle.com/cpn · OpenAPI `cpn-ofi.yaml`

## C.1 Participation requirements

- **Who:** "PSPs, fintechs, enterprises, and banks" (circle.com/cpn); the docs frame participants as **OFIs** (Originating Financial Institutions) and **BFIs** (Beneficiary Financial Institutions). Circle states 200+ financial institutions enrolled and 55+ licenses/MTLs (as of 2026-11-04). CPN is labeled **Beta** on circle.com.
- **Onboarding is gated and manual.** API keys "are provided manually during onboarding"; you request an onboarding invitation from your Circle account team, then use **Circle hub** (`https://hub.circle.com`) or the **sandbox hub** (`https://hub-sandbox.circle.com`). "Circle Console credentials don't work with CPN" — a valid Console key can still get `401` if your org isn't provisioned.
- **Two operating modes:** *Self-managed* (you hold stablecoins, custody, compliance) and *Managed* (Circle handles licensing, custody, compliance, treasury, settlement). You can switch modes without re-integrating.
- KYC/KYB, Travel Rule data, RFI handling, and sanctions screening are part of the flow (RFI endpoints exist).

## C.2 API access model, endpoints, corridors

- **Base host:** `https://api.circle.com` (single host; testnet is a separate environment/credentials, see mainnet-vs-testnet page).
- **Auth:** `Authorization: Bearer {YOUR_API_KEY}`; keys provisioned at onboarding; optional **IP allowlist**; HTTPS only; 401 `Invalid Credentials` otherwise.
- **Idempotency:** `idempotencyKey` (UUID v4) **required in body** for payment/transaction creation.

| Purpose | Method + path |
|---|---|
| Config overview | `GET /v1/cpn/configurations/overview` |
| **Supported routes / corridors** | `GET /v1/cpn/configurations/routes`, `GET /v1/cpn/configurations/enabledRoutes` |
| **Quote** | `POST /v1/cpn/quotes`, `GET /v1/cpn/quotes/{quoteId}` |
| **Payment** | `POST /v1/cpn/payments`, `GET /v1/cpn/payments`, `GET /v1/cpn/payments/{paymentId}` |
| Payment requirements | `GET /v1/cpn/payments/requirements?quoteId=…` |
| On-chain transaction | `POST /v1/cpn/payments/{paymentId}/transactions` (+ `GET .../{transactionId}`, `POST .../submit`, `POST .../transactions/accelerate`) |
| Transactions **V2** | `POST /v2/cpn/payments/{paymentId}/transactions`, `GET /v2/cpn/payments/{paymentId}/transactions/{transactionId}`, `POST /v2/…/submit` |
| RFIs | `GET /v1/cpn/payments/{paymentId}/rfis/{rfiId}`, `POST .../submit`, `POST .../files` |
| Refunds | `GET /v1/cpn/payments/{paymentId}/refunds/{refundId}` |
| Documents / receipts | `GET /v1/cpn/documents`, `GET /v1/cpn/documents/{documentId}` |
| Support ticket | `POST /v1/cpn/supportTickets` |
| Webhook subscriptions | `POST|GET /v2/cpn/notifications/subscriptions`, `GET|PATCH|DELETE /v2/cpn/notifications/subscriptions/{id}` |
| **Webhook public key** | `GET /v2/cpn/notifications/publicKey/{id}` |

**Quote request (real example):** `paymentMethodType`, `senderCountry`, `destinationCountry`, `sourceAmount{currency}`, `destinationAmount{amount,currency}`, `blockchain`, `senderType`, `recipientType`, `transactionVersion:"VERSION_2"`. Response includes `id`, `quoteExpireDate`, `cryptoFundsSettlementExpireDate`, `sourceAmount`, `destinationAmount`, `exchangeRate{rate,pair}`, `fees{totalAmount,breakdown[]}`, `fiatSettlementTime{min,max,unit}`.
**Quotes are short-lived** — "can be shorter than 30 seconds" on some corridors; always drive off `quoteExpireDate`, never a fixed TTL.

**Webhook event types (CPN):** `cpn.payment.*`, `cpn.transaction.completed`, `cpn.transaction.failed`, `cpn.refund.created` (plus subscription-level types). CPN has its own public-key endpoint and its own source-IP set (`35.169.154.32`, `3.90.127.28`, `3.230.111.7`, `54.88.227.75`, same for mainnet and testnet).

**Corridors / currencies:** not hardcoded — you must call `/v1/cpn/configurations/routes` (or `enabledRoutes`) for your account's live matrix. Documented destination methods/currencies include: AR `WIRE` USD; BR `PIX` BRL + `WIRE` USD; CL `WIRE` USD; CN `CIPS` CNY + `WIRE` CNY/USD; CO `BANK-TRANSFER`/`NEQUI` COP + `WIRE` USD; EU `WIRE` USD + SEPA; HK `CHATS` HKD/USD, `FPS` HKD, `WIRE`; IN `IMPS`/`NEFT`/`RTGS` INR; JP `WIRE` USD; KE `WIRE` USD; MX `SPEI` MXN + `WIRE` USD; **NG `BANK-TRANSFER` NGN + `WIRE` USD**; SG `BANK-TRANSFER` SGD; ZA/KR/TW `WIRE` USD; US `FEDWIRE` USD.

**Nigeria / NGN — yes, supported.** Both (a) Nigeria is marked ✅ in the CPN supported-countries table (`NG`, used in `senderCountry`), and (b) NGN is a live **payout** corridor via `BANK-TRANSFER` over **NIBSS** instant payments, ~**5 minutes**. USD `WIRE` to Nigeria is also listed (1–2 business days). Conditions: your account must be provisioned for that route (verify with `enabledRoutes`) and standard CPN onboarding/compliance applies.

## C.3 Is CPN included with a Wallets account?

**No.** CPN is a separately provisioned network product: keys are issued manually at onboarding, Console credentials are explicitly rejected, and an unprovisioned org gets `401` even with a valid Circle key. A Wallets account gives you wallets + Gas Station; it does not enroll you in CPN, and CPN requires its own commercial agreement/compliance onboarding.

---

# D. CCTP

Sources: https://developers.circle.com/cctp · /cctp/concepts/supported-chains-and-domains · /cctp/concepts/finality-and-block-confirmations · /cctp/concepts/fees · /cctp/references/contract-addresses · /cctp/references/attestation-verification · /cctp/howtos/retry-failed-mint · /cctp/howtos/get-transfer-fee · OpenAPI `cctp.yaml`

## D.1 Chains, contracts, flow, attestation, fees, finality, recovery

**Supported chains (30):** Aptos, Arbitrum, Arc, Avalanche, BNB Smart Chain (USYC only), Codex, Cronos, EDGE, Ethereum, HyperEVM, Injective, Ink, Linea, Monad, Morph, OP Mainnet, Pharos, Plasma, Plume, Polygon PoS, Sei, Solana, Sonic, Starknet, Stellar, Sui, Unichain, World Chain, X Layer, XDC. Every listed mainnet implies its official testnet.

**Domain IDs (exact):** 0 Ethereum · 1 Avalanche · 2 OP Mainnet · 3 Arbitrum · 5 Solana · 6 Base · 7 Polygon PoS · 8 Sui · 9 Aptos · 10 Unichain · 11 Linea · 12 Codex · 13 Sonic · 14 World Chain · 15 Monad · 16 Sei · 17 BNB Smart Chain · 18 XDC · 19 HyperEVM · 21 Ink · 22 Plume · 25 Starknet · 26 Arc · 27 Stellar · 28 EDGE · 29 Injective · 30 Morph · 31 Pharos · 32 Cronos · 33 Plasma · 37 X Layer. Domains are **not** public chain IDs.

**Contracts (EVM, identical address on nearly every chain):**
- `TokenMessengerV2` = `0x28b5a0e9C621a5BadaA536219b3a228C8168cf5d` (EDGE is the exception: `0x98706A006bc632Df31CAdFCBD43F38887ce2ca5c`)
- `TokenMessengerWithFees` = `0x71f54F818671cD0D7ea140Da213e5C8b5C92a408` (used for upfront-fee flows)
- `MessageTransmitterV2` = `0x81D40F21F12A8F0E3252Bccb954D722d4c464B64`
- Full non-EVM addresses: Solana programs / Stellar / Starknet pages; source repo https://github.com/circlefin/evm-cctp-contracts

**Flow (direct contract calls):** on source → approve USDC → `depositForBurn(amount, destinationDomain, mintRecipient, burnToken, destinationCaller, maxFee, minFinalityThreshold)`; Circle attests; on destination → `receiveMessage(message, attestation)` on `MessageTransmitterV2` mints USDC. `minFinalityThreshold` ≤ **1000** = Fast Transfer, ≥ **2000** = Standard.

**Attestation service:** `https://iris-api.circle.com` (mainnet) / `https://iris-api-sandbox.circle.com` (testnet), **no API key**.
- `GET /v1/attestations/{messageHash}` (messageHash = `keccak256(message)`)
- `GET /v2/messages/{sourceDomainId}?transactionHash=0x…` or `?nonce=…` (at least one required) — returns `messages[]` with `status`, `message`, `attestation`, `decodedMessage`
- `GET /v2/publicKeys`, `GET /v1/publicKeys`
- `POST /v2/reattest/{nonce}` — re-attest a pre-finality message
- `GET /v2/fastBurn/USDC/allowance` — remaining Fast Transfer allowance
- `GET /v2/burn/USDC/fees/{sourceDomainId}/{destDomainId}?forward=&hyperCoreDeposit=` — fee in **bps** per `finalityThreshold`
- `POST /v2/quote/burn/usdc/{sourceDomainId}/{destDomainId}` — signed upfront-fee quote (EVM source only)

**Fees:** **Standard Transfer is free.** Fast Transfer charges a route-dependent fee, **deducted from the minted amount** on the destination (or paid upfront on source for full-amount delivery). Fee is in **basis points** (`minimumFee: 1` = 0.01%). You pass `maxFee` in subunits; if the actual fee exceeds it, the **source transaction reverts** and nothing is burned. Practical guidance from docs: fetch the fee, add a 10–20% buffer.

**Finality / attestation timing:** Fast — Ethereum 2 blocks (~20 s), most L2s 1 block (~8 s), Solana 2–3 (~0.4–0.6 s), Starknet 4 (~20 s). Standard — Ethereum ~65 blocks (~15–19 min), Base/Arbitrum/Codex "~65 ETH blocks", Linea 1 block but ~6–32 h, Arc/Aptos/Cronos 1 block (~0.5 s). Fast Transfer is disabled as a source on chains where standard is already fast (Aptos, Arc, Avalanche, BNB, Cronos, HyperEVM, Injective, Monad, Pharos, Plasma, Polygon, Sei, Sonic, Stellar, Sui, XDC).

**Failure recovery:** minting is **idempotent** (attestation nonce is single-use; re-submitting reverts with "nonce already used" but cannot double-mint). Recovery steps: check recipient balance → check explorer for `receiveMessage` → check attestation status → re-submit `receiveMessage`; if the attestation expired, call `POST /v2/reattest/{nonce}` for a fresh one. Common causes: insufficient gas, wrong `MessageTransmitterV2` address, `destinationCaller` restriction, missing Solana token account.

## D.2 Is there a Circle API/SDK for CCTP?

**Mostly no — it is direct smart-contract calls, plus a read-only/quote HTTP API.** Circle does **not** expose a "transfer USDC for me" CCTP endpoint. What Circle provides:
1. The **attestation/fee/quote API** above (no auth).
2. **Bridge Kit SDK** — `@circle-fin/bridge-kit` (npm), which wraps CCTP (and Gateway) into a few lines; recommended for frontends. `@circle-fin/provider-cctp-v2`, `@circle-fin/adapter-viem-v2`, `@circle-fin/adapter-solana` are its providers/adapters.
3. **Forwarding Service** (optional): Circle forwards the destination mint, so you don't submit `receiveMessage` yourself.
4. CCTP also appears inside Circle Wallets: a dev-controlled wallet can `depositForBurn` via `POST /v1/w3s/developer/transactions/contractExecution`.

---

# E. Gateway and other products (brief)

| Product | What it does | Eligibility / access |
|---|---|---|
| **Circle Gateway** | Unified cross-chain balance: deposit USDC/EURC/cirBTC into non-custodial Gateway Wallet escrow contracts on any source chain, then mint instantly (<500 ms) on any destination with one API call. Separate balance per asset; never converts. 7-day trustless withdrawal; ERC-1271 contract signatures. | **Fully permissionless — no sign-up, no API key.** SDK: `@circle-fin/unified-balance-kit`. Hosts `https://gateway-api.circle.com` / `https://gateway-api-testnet.circle.com`. API: `GET /v1/balances`, `POST /v1/estimate`, `GET /v1/info`, `POST /v1/transfer`, `GET /v1/transfer/{id}`, `GET /v1/transferSpec/{transferSpecHash}`, `GET /v1/deposits`, `POST /v1/batch/submit`, plus `/v2/notifications/subscriptions/permissionless` and `/v2/notifications/publicKey/{id}`. USDC on 13 chains (Arbitrum, Arc, Avalanche, Base, Ethereum, HyperEVM, OP, Polygon, Sei, Solana, Sonic, Unichain, World Chain); EURC/cirBTC on a subset. Gateway Nanopayments = gasless sub-cent x402 payments (`@circle-fin/x402-batching`). |
| **Circle Contracts** (Smart Contract Platform) | Deploy (bytecode or pre-audited templates: ERC-20, ERC-721, ERC-1155, airdrop) and interact with contracts via Console or API; event monitoring; pairs with dev-controlled wallets + Gas Station for gasless deploys. | Circle developer account + API key; separate OpenAPI spec (`smart-contract-platform.yaml`). |
| **USYC** | On-chain representation of Hashnote International Short Duration Yield Fund (reverse repo on U.S. govt securities); ERC-20, T+0 subscription/redemption in USDC, on-chain oracle price. | **Not available to U.S. Persons** (Reg S). Qualified investors only; onboarding via Circle Help Center. Issued by Circle International Bermuda (BMA), fund licensed by CIMA. Also supported on BNB Smart Chain for CCTP. |
| **StableFX** | 24/7 stablecoin FX (USDC/EURC/cirBTC pairs), maker/taker model, signed quotes. | Institutional; separate Console roles & API key permissions (`Read & Write` vs `Read Only`; makers can't create quotes/trades via API). |
| **xReserve** | Lets a blockchain/issuer launch a USDC-backed stablecoin natively on their chain (deposit USDC, mint the chain's stablecoin). | Blockchain/issuer partnerships. |
| **Digital Asset Accounts (DAA)** | Branded, per-business-customer accounts with fiat on-ramps, crypto transfers, real-time balances, custody by Circle. **This is where per-customer accounts live.** | Distributors; SDKs `@circle-fin/daa-node-sdk`, web/RN/iOS/Android DAA SDKs; hosts `api-sandbox` / `api`. |
| **Paymaster** | Permissionless ERC-4337 paymaster letting *users* pay gas in USDC; 10% fee; any 4337 wallet. | No Circle account needed. |
| **Agent Stack / Circle CLI** | CLI + agent wallets + nanopayments (x402) for autonomous agents. | Developer account; some flows keyless. |

---

# F. SDKs

Versions verified against the npm registry on **2026-12-10** (npm is authoritative for published versions; the docs pages state package names, not versions).

| Package | Latest | Covers | Notes |
|---|---|---|---|
| `@circle-fin/developer-controlled-wallets` | **10.8.1** | Full dev-controlled surface: `initiateDeveloperControlledWalletsClient({apiKey, entitySecret})`, `createWalletSet`, `createWallets`, `createTransaction`, `registerEntitySecretCiphertext`. Auto re-encrypts `entitySecretCiphertext` per request. Node ≥ 22. | **This is the W3S SDK successor.** `@circle-fin/w3s-sdk` does **not** exist on npm (404) — it was renamed. |
| `@circle-fin/user-controlled-wallets` | **10.8.1** | Server-side user-controlled wallets (create user/challenge, etc.). | Node ≥ 22. |
| `@circle-fin/smart-contract-platform` | **10.8.1** | Contracts: deploy bytecode/templates, execute reads/writes, event subscriptions. | Same 10.x release train. |
| `@circle-fin/w3s-pw-web-sdk` | **1.1.11** | Browser SDK for user-controlled wallets (PIN/social/email, confirmation UI). | Official GitHub mirror `circlefin/w3s-pw-web-sdk`. |
| `@circle-fin/bridge-kit` | **1.17.5** | CCTP/Gateway cross-chain USDC transfers in a few lines; providers `@circle-fin/provider-cctp-v2`, `@circle-fin/provider-gateway-v1`, `@circle-fin/provider-cctpx`, adapters `@circle-fin/adapter-viem-v2`, `@circle-fin/adapter-solana`. | Recommended for CCTP. |
| `@circle-fin/unified-balance-kit` | **1.10.5** | Gateway deposit / transfer / spend. | |
| `@circle-fin/x402-batching` | **4.0.0** | Gateway Nanopayments buyer/seller (x402, gasless batched settlement). | |
| `@circle-fin/circle-sdk` | **2.9.0** | Legacy **Circle API / Circle Mint / Payouts** Node SDK (`circlefin/circle-nodejs-sdk`). Docs list it as the "Mint Payouts SDK (Server)". | Older release train; not deprecated on npm, but Mint docs use raw REST throughout. |
| `@circle-fin/daa-node-sdk` | **0.2.6** | Digital Asset Accounts server SDK: `createDaaClient({environment:"sandbox"|"production", apiKey})`. | |
| Python | — | `circle-developer-controlled-wallets`, `circle-user-controlled-wallets`, `circle-smart-contract-platform` (PyPI). | Pydantic v2 upgrade doc exists. |

**Deprecations / renames:** `@circle-fin/w3s-sdk` → replaced by `@circle-fin/developer-controlled-wallets` + `@circle-fin/user-controlled-wallets` (old name absent from npm). **Kit keys are legacy** — no longer creatable, visible at `console.circle.com/legacy-keys`, still work, no EOL date. **Webhooks v1 (SNS) are legacy** and being phased out. **CCTP V1 is legacy** (Noble/Sui/Aptos still require V1).

**Is REST required for missing operations?** Yes, in these cases:
- **Entity secret registration/reset and recovery-file download** — Console or the SDK helper only; no documented public REST endpoint.
- **Wallet-set/webhook/Console-only configuration** (Gas Station policy creation, webhook logs, recipient-address approval in Mint, API key creation) — UI only.
- **SDK coverage gaps vs REST:** the SDKs are generated from the same OpenAPI specs, so endpoint coverage is broad, but anything not surfaced as a typed method (e.g. newer `/v2/...` webhook-subscription management, `transactions/lowestNonceTransaction`, monitored-token scope changes) should be assumed to require raw REST. The docs never publish a method-by-method coverage matrix — **UNVERIFIED**.
- CCTP mint/burn is **contract calls**, not REST — the SDK only helps via Bridge Kit.

**Official collections:** Wallets Postman collection — https://developers.circle.com/api-reference/wallets/postman (collections: API Overview, Core Functionality, Crypto Deposits, Crypto Payouts). Circle Mint Postman collections — https://developers.circle.com/api-reference/circle-mint/postman (API Overview `21445022-e6b3ea60-…`, Core Functionality `21445022-3e1635b1-…`, Crypto Deposits `21445022-27cbac71-…`, Crypto Payouts `21445022-53206224-…`).

---

# G. Webhook signature verification — exact algorithm

**Canonical page:** https://developers.circle.com/api-reference/verify-webhook-signatures (applies to **all** v2 notifications; only the public-key endpoint differs per product).

**Algorithm:** `ECDSA_SHA_256` — ECDSA over **SHA-256** of the **raw request body bytes**, signature **base64-encoded**, on a **P-256 (secp256r1)** key.

**Headers (exact names):**
| Header | Content |
|---|---|
| `X-Circle-Signature` | base64-encoded ECDSA signature **of the raw body** |
| `X-Circle-Key-Id` | UUID; use as `{id}` to fetch the public key |

**Public key endpoint per product (all on `https://api.circle.com`, Bearer auth):**
| Product | Endpoint |
|---|---|
| Wallets, Contracts, Gateway, Circle Mint, Digital Asset Accounts, CPN Managed Payments, End User Onboarding | `GET /v2/notifications/publicKey/{id}` |
| CPN | `GET /v2/cpn/notifications/publicKey/{id}` |
| StableFX | `GET /v2/stablefx/notifications/publicKey/{id}` |

Response: `{"data":{"id","algorithm":"ECDSA_SHA_256","publicKey":"MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE…","createDate"}}`. `publicKey` is **base64 of a DER SubjectPublicKeyInfo** (starts `MFkw…` ⇒ `30 59 30 13 06 07 2A8648CE3D0201 …` = EC P-256). "The public key for a given `keyId` is static, so cache the result."

**Rules that break implementations:**
1. **Verify against the raw bytes.** Parsing JSON and re-serializing changes byte order and invalidates the signature. Use a raw-body capture (`express.raw({type:'application/json'})`, `fastify-raw-body`, Next.js `await req.text()`, etc.).
2. **Do not** hash manually then sign — `createVerify("SHA256")` / `ec.ECDSA(SHA256())` does the hashing.
3. Signature is **base64**, not hex, and is **DER-encoded** (not raw r||s).
4. Fetch by `X-Circle-Key-Id`; don't hardcode one key. Cache by keyId.
5. Reject on failure; combine with Circle's **source-IP allowlist** (A.6).

**Official Node.js sample (verbatim from the docs):**
```ts
import { createVerify, createPublicKey, KeyObject } from "crypto";

const publicKeyCache = new Map<string, KeyObject>();

async function getPublicKey(keyId: string): Promise<KeyObject> {
  const cached = publicKeyCache.get(keyId);
  if (cached) return cached;

  // Replace <public_key_endpoint> with your product's endpoint.
  const response = await fetch(
    `https://api.circle.com/<public_key_endpoint>/${keyId}`,
    { headers: { Authorization: `Bearer ${process.env.CIRCLE_API_KEY}` } },
  );
  const { data } = await response.json();

  const publicKey = createPublicKey({
    key: Buffer.from(data.publicKey, "base64"),
    format: "der",
    type: "spki",
  });
  publicKeyCache.set(keyId, publicKey);
  return publicKey;
}

export async function verifyWebhook(
  rawBody: string,
  signature: string,
  keyId: string,
): Promise<boolean> {
  const publicKey = await getPublicKey(keyId);
  const verifier = createVerify("SHA256");
  verifier.update(rawBody);
  return verifier.verify(publicKey, signature, "base64");
}
```

**Official Python sample (verbatim):**
```python
import base64, os, requests
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec

public_key_cache: dict = {}

def get_public_key(key_id: str):
    if key_id in public_key_cache:
        return public_key_cache[key_id]
    response = requests.get(
        f"https://api.circle.com/<public_key_endpoint>/{key_id}",
        headers={"Authorization": f"Bearer {os.environ['CIRCLE_API_KEY']}"},
    )
    data = response.json()["data"]
    public_key = serialization.load_der_public_key(base64.b64decode(data["publicKey"]))
    public_key_cache[key_id] = public_key
    return public_key

def verify_webhook(raw_body: bytes, signature_b64: str, key_id: str) -> bool:
    public_key = get_public_key(key_id)
    try:
        public_key.verify(base64.b64decode(signature_b64), raw_body, ec.ECDSA(hashes.SHA256()))
        return True
    except InvalidSignature:
        return False
```

**Replay / duplicate guidance:** v2 is **at-least-once**; dedupe on `notificationId` (stable across retries). Do **not** rely on ordering — `CONFIRMED` can arrive after `COMPLETE` or not at all. There is no documented timestamp-tolerance window or signature-expiry check; replay defense is (a) `notificationId` dedupe and (b) acting only on state transitions that are valid per the state machine. Webhook Logs in Console let you inspect and resend.

---

# Verified-facts summary table

| # | Fact | URL |
|---|---|---|
| 1 | Wallets API host is `https://api.circle.com` for both testnet and mainnet | https://developers.circle.com/openapi/developer-controlled-wallets.yaml |
| 2 | Key format `PREFIX:KEY_ID:SECRET`; `TEST_API_KEY` / `LIVE_API_KEY`; sent as `Authorization: Bearer <full key>`; no base64 | https://developers.circle.com/api-reference/keys |
| 3 | API key access levels: Standard vs Restricted Access (per product) | https://developers.circle.com/contracts/create-api-key |
| 4 | Entity secret = 32 bytes / 64 hex; ciphertext = base64(RSA-OAEP-SHA256(bytes)) with MGF1-SHA256; single-use per request | https://developers.circle.com/wallets/dev-controlled/entity-secret-management |
| 5 | Entity public key: `GET /v1/w3s/config/entity/publicKey` (PEM) | https://developers.circle.com/api-reference/wallets/programmable-wallets/get-public-key |
| 6 | Entity secret is sent as body field `entitySecretCiphertext`, **not** a header | https://developers.circle.com/openapi/developer-controlled-wallets.yaml |
| 7 | Registration via Console configurator or SDK helper; no public REST endpoint documented | https://developers.circle.com/wallets/dev-controlled/register-entity-secret |
| 8 | Recovery file is one-time download; only reset mechanism; rotation invalidates it | https://developers.circle.com/wallets/dev-controlled/entity-secret-management |
| 9 | Wallet set create: `POST /v1/w3s/developer/walletSets` (`entitySecretCiphertext`,`idempotencyKey`,`name`) | https://developers.circle.com/api-reference/wallets/developer-controlled-wallets/create-wallet-set |
| 10 | Wallet create: `POST /v1/w3s/developer/wallets`, `count` 1–200, `accountType` SCA/EOA default EOA | https://developers.circle.com/api-reference/wallets/developer-controlled-wallets/create-wallet |
| 11 | List wallets: `GET /v1/w3s/wallets` (+ balances variant `GET /v1/w3s/developer/wallets/balances`) | https://developers.circle.com/api-reference/wallets/developer-controlled-wallets/get-wallets |
| 12 | Wallet balance: `GET /v1/w3s/wallets/{id}/balances` → `data.tokenBalances[].amount` (decimal string) | https://developers.circle.com/api-reference/wallets/developer-controlled-wallets/list-wallet-balance |
| 13 | Transfer create: `POST /v1/w3s/developer/transactions/transfer`; `amounts` are decimal strings in whole token units | https://developers.circle.com/api-reference/wallets/developer-controlled-wallets/create-developer-transaction-transfer |
| 14 | Transfer response is only `{data:{id,state}}` | same OpenAPI spec |
| 15 | Estimate fee: `POST /v1/w3s/transactions/transfer/estimateFee` → `low/medium/high` | https://developers.circle.com/api-reference/wallets/developer-controlled-wallets/create-transfer-estimate-fee |
| 16 | Cancel: `POST /v1/w3s/developer/transactions/{id}/cancel` (best-effort; unsupported on Arbitrum/Solana) | https://developers.circle.com/api-reference/wallets/developer-controlled-wallets/create-developer-transaction-cancel |
| 17 | Accelerate: `POST /v1/w3s/developer/transactions/{id}/accelerate` | https://developers.circle.com/api-reference/wallets/developer-controlled-wallets/create-developer-transaction-accelerate |
| 18 | Token details: `GET /v1/w3s/tokens/{id}`; no "list tokens" endpoint | https://developers.circle.com/api-reference/wallets/developer-controlled-wallets/get-token-id |
| 19 | Chain codes: ETH/ETH-SEPOLIA, MATIC/MATIC-AMOY, BASE/BASE-SEPOLIA, OP/OP-SEPOLIA, ARB/ARB-SEPOLIA, AVAX/AVAX-FUJI, SOL/SOL-DEVNET, APTOS/APTOS-TESTNET, ARC/ARC-TESTNET, MONAD/MONAD-TESTNET, UNI/UNI-SEPOLIA, NEAR/NEAR-TESTNET, EVM/EVM-TESTNET | https://developers.circle.com/wallets/supported-blockchains |
| 20 | USDC/EURC/native token IDs (UUIDs) per chain | https://developers.circle.com/wallets/tokens |
| 21 | Webhook event types: `transactions.inbound`, `transactions.outbound`, `challenges.*`, `contracts.*`, `modularWallet.*`, `travelRule.*`, `rampSession.*` | https://developers.circle.com/openapi/configurations_2.yaml |
| 22 | No `wallets.created` / `transactions.created` event exists | same enum |
| 23 | v2 envelope: `subscriptionId`,`notificationId`,`notificationType`,`notification`,`timestamp`,`version`=2 | https://developers.circle.com/api-reference/webhooks |
| 24 | Subscription: `POST /v2/notifications/subscriptions` `{endpoint,notificationTypes}`; `*` ⇒ unrestricted | https://developers.circle.com/api-reference/wallets/common/create-subscription |
| 25 | Endpoint must handle HEAD + POST; 2XX required; at-least-once; dedupe on `notificationId`; no ordering | https://developers.circle.com/api-reference/webhook-endpoints |
| 26 | Circle source IPs for Wallets/Mint/Gateway prod + sandbox (4 each) | https://developers.circle.com/api-reference/webhook-endpoints |
| 27 | Signature = ECDSA_SHA_256 over raw body; headers `X-Circle-Signature` (base64) + `X-Circle-Key-Id` (UUID) | https://developers.circle.com/api-reference/verify-webhook-signatures |
| 28 | Public key: `GET /v2/notifications/publicKey/{id}` → base64 DER SPKI P-256; cache by keyId | same |
| 29 | Tx states: INITIATED, QUEUED, CLEARED, SENT, STUCK, CONFIRMED, COMPLETE, FAILED, DENIED, CANCELLED | https://developers.circle.com/api-reference/wallets/transaction-states-and-errors |
| 30 | Cancellable in INITIATED/QUEUED/SENT; accelerable in SENT/STUCK; CONFIRMED may be skipped | same |
| 31 | `transactionType` = INBOUND / OUTBOUND; `operation` = TRANSFER / CONTRACT_EXECUTION / CONTRACT_DEPLOYMENT | https://developers.circle.com/openapi/developer-controlled-wallets.yaml |
| 32 | Gas Station = Circle paymaster (EVM) / fee-payer (Solana); policy created+activated in Console; no policy ID in requests; 5% fee | https://developers.circle.com/wallets/gas-station/policy-management |
| 33 | Gas Station billing: monthly or $100 accrual; 7-day terms or policies pause | https://developers.circle.com/wallets/gas-station/billing |
| 34 | Rate limits: GET 20 rps, POST 5 rps, 10 rps for listed endpoints, 429 on exceed | https://developers.circle.com/api-reference/wallets/rate-limits |
| 35 | Idempotency: `idempotencyKey` in body, UUID v4, replay returns original response | https://developers.circle.com/api-reference/idempotent-requests |
| 36 | Pagination: `pageBefore`/`pageAfter`/`pageSize` (1–50)/`order`; use `Link` header rel=next | https://developers.circle.com/openapi/developer-controlled-wallets.yaml |
| 37 | Circle Mint hosts: `api-sandbox.circle.com` / `api.circle.com`; auth `Bearer YOUR_API_KEY` (no prefix documented) | https://developers.circle.com/circle-mint/quickstarts/getting-started |
| 38 | Mint balances: `GET /v1/businessAccount/balances` → `available[]`,`unsettled[]` keyed by fiat code | https://developers.circle.com/api-reference/circle-mint/account/list-business-balances |
| 39 | Mint on-chain send: `POST /v1/businessAccount/transfers` with `destination.type=verified_blockchain` + `addressId` | https://developers.circle.com/circle-mint/quickstarts/mint-and-redeem |
| 40 | Redeem: `POST /v1/businessAccount/payouts` with `destination.type=wire` | same |
| 41 | Wire instructions: `GET /v1/businessAccount/banks/wires/{id}/instructions` (trackingRef + beneficiary account) | https://developers.circle.com/api-reference/circle-mint/account/get-business-wire-account-instructions |
| 42 | VAN is per linked bank account, `virtualAccountEnabled` flag; not per end customer | https://developers.circle.com/circle-mint/concepts/how-minting-works |
| 43 | Per-customer accounts = Digital Asset Accounts product, not Circle Mint | https://developers.circle.com/digital-asset-accounts |
| 44 | Mint currencies: USD→USDC, EUR→EURC, CIRBTC→cirBTC; chain-code lists per asset | https://developers.circle.com/circle-mint/references/supported-chains-and-currencies |
| 45 | Mint rails: Fedwire, SWIFT, RTP, SPEI, SEPA, CHATS, book transfer, CUBIX, PIX | https://developers.circle.com/circle-mint/howtos/deposit-fiat |
| 46 | Mint settlement: domestic wire same day; RT seconds; international 1–3 days; payouts next business day | https://developers.circle.com/circle-mint/concepts/how-minting-works |
| 47 | Mint is institutional-only, not individuals; 185+ countries; KYC/KYB/sanctions | https://www.circle.com/circle-mint |
| 48 | Circle Match: batch auction, uniform clearing fee in bps, mint rebate / redeem cap; Mint customers only | https://developers.circle.com/circle-match |
| 49 | CPN auth: Bearer, keys issued manually at onboarding; Console credentials rejected | https://developers.circle.com/cpn/concepts/api/api-integration |
| 50 | CPN base host `https://api.circle.com`; quotes `POST /v1/cpn/quotes`; payments `POST /v1/cpn/payments` | https://developers.circle.com/openapi/cpn-ofi.yaml |
| 51 | CPN corridors discovered via `GET /v1/cpn/configurations/routes` / `enabledRoutes` | same |
| 52 | Nigeria supported (NG ✅); NGN payouts via `BANK-TRANSFER`/NIBSS ~5 min; USD `WIRE` 1–2 days | https://developers.circle.com/cpn/references/payments/supported-payment-methods |
| 53 | CPN webhooks: `GET /v2/cpn/notifications/publicKey/{id}`; events `cpn.payment.*`, `cpn.transaction.completed/failed`, `cpn.refund.created` | https://developers.circle.com/openapi/configurations.yaml |
| 54 | CPN is not part of a Wallets account (separate provisioning) | https://developers.circle.com/cpn/concepts/api/api-integration |
| 55 | CCTP domains 0–37 (list); not public chain IDs | https://developers.circle.com/cctp/concepts/supported-chains-and-domains |
| 56 | CCTP TokenMessengerV2 `0x28b5a0e9C621a5BadaA536219b3a228C8168cf5d`; MessageTransmitterV2 `0x81D40F21F12A8F0E3252Bccb954D722d4c464B64` | https://developers.circle.com/cctp/references/contract-addresses |
| 57 | Attestation hosts `iris-api.circle.com` / `iris-api-sandbox.circle.com`; `GET /v1/attestations/{messageHash}`, `GET /v2/messages/{sourceDomainId}` | https://developers.circle.com/openapi/cctp.yaml |
| 58 | CCTP Standard free; Fast fee in bps deducted at mint or paid upfront; `maxFee` revert protection | https://developers.circle.com/cctp/concepts/fees |
| 59 | Fast vs Standard finality tables (`minFinalityThreshold` 1000 / 2000) | https://developers.circle.com/cctp/concepts/finality-and-block-confirmations |
| 60 | CCTP mint is idempotent; reattest via `POST /v2/reattest/{nonce}`; retry `receiveMessage` | https://developers.circle.com/cctp/howtos/retry-failed-mint |
| 61 | CCTP has no transfer API — direct contract calls; Bridge Kit `@circle-fin/bridge-kit` | https://developers.circle.com/cctp |
| 62 | Gateway is permissionless, no API key; hosts `gateway-api.circle.com` / `-testnet` | https://developers.circle.com/gateway |
| 63 | USYC not available to U.S. Persons (Reg S), qualified investors | https://developers.circle.com/tokenized/usyc/overview |
| 64 | SDK `@circle-fin/developer-controlled-wallets` 10.8.1; auto-encrypts entity secret | https://developers.circle.com/sdks/developer-controlled-wallets-nodejs-sdk |
| 65 | `@circle-fin/w3s-sdk` does not exist on npm (renamed) | https://registry.npmjs.org/@circle-fin%2Fw3s-sdk |
| 66 | Kit keys legacy (no new ones, no EOL) | https://developers.circle.com/api-reference/keys |

---

# UNVERIFIED / GATED

1. **Entity-secret registration REST endpoint.** No public spec or reference page documents it. Registration is Console-only or via the SDK helper; the SDK's internal path is not published. Do not invent `POST /v1/w3s/config/entity/entitySecret` — it is not in the current public spec. **GATED/UNVERIFIED.**
2. **`GET /v1/w3s/config/entity` response shape** (app ID) — listed in the spec but its schema is only `EntityConfig` with no field detail in the published file. **UNVERIFIED field names.**
3. **Circle Mint per-jurisdiction eligibility list.** Docs say "specific regions" and link to a gated help-center article; the developer docs do not enumerate eligible countries. Application is via `circle.com/mint-contact`. **GATED.**
4. **Circle Mint fee schedule** (mint fee, redemption fee bps, wire fees). Not published numerically; only `GET /v1/fees/redemption/dailyReports` and the Circle Match bps auction model are documented. **GATED/COMMERCIAL.**
5. **Circle Mint production API key format.** Docs show `Bearer YOUR_API_KEY` only; whether production keys carry a prefix (like Wallets' `LIVE_API_KEY:`) is not documented. **UNVERIFIED.**
6. **Circle Mint rate limits.** Not published. **UNVERIFIED.**
7. **CPN pricing/fees and the full live corridor matrix.** Fees come back in quotes; corridors are per-account via `enabledRoutes`. The public "supported countries" table is a policy allowlist, not a live corridor list. **PER-ACCOUNT/GATED.**
8. **CPN eligibility criteria** (licensing thresholds, which entity types are accepted in which jurisdiction) — only "PSPs, fintechs, enterprises, banks" + manual onboarding; no published checklist. **GATED.**
9. **CPN NGN commercial conditions** (limits, per-ticket caps, FX spread). Only the rail + ~5-minute timing are documented. **GATED.**
10. **Per-chain confirmation counts for Wallets `COMPLETE`.** Referenced on `/wallets/blockchain-confirmations` but not enumerated in the OpenAPI enums; read that page's table for current values. **PARTIALLY VERIFIED.**
11. **SDK method-by-method REST coverage.** No published matrix; assume gaps and fall back to REST. **UNVERIFIED.**
12. **Gateway/Contracts/USYC eligibility nuance.** Gateway is permissionless; Contracts needs an account; USYC is Reg S / qualified-investor and onboarding runs through the Help Center — the exact investor questionnaire is not public. **PARTIALLY GATED.**
13. **Webhook signature timestamp tolerance / replay window.** Not documented. Only `notificationId` dedupe and IP allowlisting are prescribed. **UNVERIFIED — do not assume a tolerance window.**
14. **v1 (SNS) webhook details.** Legacy; migration article lives on help.circle.com (not developers.circle.com). Details of SNS `SigningCertURL` verification are only described at a high level. **LEGACY/GATED.**
15. **Docs are mid-migration.** Several reference pages still link to `/w3s/...` and `/api-reference/w3s/...` paths that 404, and some OpenAPI descriptions reference removed pages. Where a link 404s, the same content was located under `/wallets/...` or in the OpenAPI spec; anything not found is listed above rather than guessed.
