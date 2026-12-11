# Sandbox credential and account verification

**Date:** 2026-12-11
**Branch:** `migration/circle-infrastructure`
**Base HEAD at start:** `39a93d12182680cf45e8bb8a59cbb6567f5d4ae3`
**Verdict:** **BLOCKED — no Circle request was made.** The API key in `.env` is still the previously exposed test key; it
was not rotated in the local environment before this run.

## Step 1 — Credential security

| Check | Result |
| --- | --- |
| `CIRCLE_ENV` | `sandbox` |
| `CIRCLE_API_KEY` format | `TEST_API_KEY:ID:SECRET`, 78 characters, valid format |
| Key changed from exposed working-tree key | **No** (hash equality check; value not printed) |
| `CIRCLE_ENTITY_SECRET` present | Yes, 64 hex / 32 bytes |
| `CIRCLE_WALLET_SET_ID` present | Yes, UUID |
| `CIRCLE_WALLETS_ENABLED` | `false` |
| Activation / probes | `false` / `false` |
| API key in tracked files or commits | No |

Because the key was unchanged, the runner stopped before any network call. Using an exposed credential for verification
would defeat the purpose of rotation.

## Step 2 — Read-only API verification

| Check | Result |
| --- | --- |
| API authentication | **Not attempted** |
| Environment confirmed by Circle | **Not attempted** |
| Wallet-set retrieval | **Not attempted** |
| Wallet-set list | **Not attempted** |
| Existing wallet list | **Not attempted** |
| Supported token lookup | **Not attempted** |
| Circle error codes / responses | None (no request) |

## Step 3 — Entity Secret assessment

**Format:** present, 64 hexadecimal characters, decodes to 32 bytes.

**SDK source inspection** (`@circle-fin/developer-controlled-wallets@10.8.1`):

- `generateEntitySecretCiphertext()` calls `getPublicKey()` (a read-only Circle request) and then encrypts the Entity Secret
  locally with WebCrypto RSA-OAEP SHA-256. It does **not** send the ciphertext anywhere.
- The standalone `generateEntitySecretCiphertext({ apiKey, entitySecret, baseUrl })` does the same.
- Registration is a separate `POST /v1/w3s/config/entity/entitySecret` mutation; that is the only place the ciphertext is
  submitted.
- No documented read-only endpoint returns “this Entity Secret is registered to this entity”.
- `getPublicKey()` proves the API key authenticates; it does not prove the Entity Secret belongs to the account.
- A successful local encryption proves only that the secret has the right shape and that the authenticated account's public
  key can encrypt it.

**Conclusion:** Entity Secret pairing is **not verified**, and cannot be verified safely with a read-only request. A
sensitive mutation (e.g. wallet-set or wallet creation) or Circle support confirmation is required. No such mutation was
performed.

## Step 4 — Wallet-set association

Not verified. The recovered UUID is configured locally, but the API key was unchanged, so no read-only request was made.
A successful `getWalletSet` or `listWalletSets` response would establish that the ID is accessible to the authenticated
account. A 404 would indicate a different account or environment; a 401 would indicate key/authentication failure.

## Step 5 — Prepared verification command

A guarded script now exists for the post-rotation run:

```bash
# After rotating in Circle Console and updating CIRCLE_API_KEY only in .env:
CIRCLE_READONLY_VERIFY=1 npm run verify:circle-readonly
```

The script:

- refuses without `CIRCLE_READONLY_VERIFY=1`;
- refuses production, non-sandbox, non-`TEST_API_KEY` keys and malformed secrets;
- refuses if a tracked env template contains the API key;
- performs **GET-only** SDK calls: public key, wallet-set list/get, wallet list, known USDC token lookup;
- generates an Entity Secret ciphertext locally but does **not** send it to Circle;
- performs no wallet-set/wallet creation, webhook registration, signing, transfer, blockchain or ledger write;
- prints masked IDs/addresses and sanitized errors only.

After reviewing the sanitized output and confirming the wallet set is accessible, set
`CIRCLE_READONLY_VERIFICATION_PASSED=true` in the deployment environment. Keep `CIRCLE_WALLETS_ENABLED=false` until the
separately authorized controlled wallet-creation test.

Expected evidence after rotation:

| Result | Meaning |
| --- | --- |
| `authentication.ok=true` | API key authenticates in sandbox |
| `walletSet.configuredFoundInFirstPage=true` or `directGet` succeeds | Wallet set belongs to the authenticated account |
| `walletSet.directGetError.status=404` | Wrong account/environment or deleted set; do not create a replacement |
| `entitySecretCiphertext.generated=true` | SDK can encrypt with the account public key; **not** proof of registration |
| `entitySecretPairingVerified=false` | Expected; no read-only pairing proof exists |

## Step 6 — Remaining blockers

1. **Rotate the exposed test key** in Circle Console and write the new key only to `.env`. The current key is unchanged.
2. Confirm the recovered Entity Secret belongs to the same Circle entity. There is no safe read-only proof; plan for a
   controlled wallet-set mutation only after explicit authorization, or ask Circle support.
3. Locate the Entity Secret recovery file. Its absence does not invalidate the secret you still hold, but it removes the
   recovery path.
4. Record Wallets/Gas Station/Mint/CPN approvals.
5. Fund a treasury wallet and obtain `CRON_SECRET` before any withdrawal test.
6. Keep EURC disabled; token IDs in the catalogue are discovery metadata, not tested custody.

## Product boundary

Circle Developer-Controlled Wallets provides blockchain wallets and USDC operations. It does **not** provide individual
customer USD account numbers or EUR IBANs, and this verification does not change that. A separate receiving-account provider
is still required for fiat bank receiving.
