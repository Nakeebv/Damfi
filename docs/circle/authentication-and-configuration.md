# Circle authentication and configuration

> The complete variable list is in [configuration-reference.md](./configuration-reference.md). This document explains the
> authentication model and the validation gates; where the two overlap, the reference is authoritative.

## Credentials

### Circle Wallets

| Variable | Format | Required when |
| --- | --- | --- |
| `CIRCLE_ENV` | `sandbox` or `production` | Any Circle credential is set |
| `CIRCLE_API_KEY` | `TEST_API_KEY:KEY_ID:SECRET` or `LIVE_API_KEY:KEY_ID:SECRET` | Wallets are enabled |
| `CIRCLE_ENTITY_SECRET` | 64 hexadecimal characters (32 bytes) | Wallets are enabled |
| `CIRCLE_WALLET_SET_ID` | UUID | Optional; created once and persisted if omitted |
| `CIRCLE_WALLETS_ENABLED` | `true` | Explicitly enables wallet money movement |
| `CIRCLE_WITHDRAWALS_ENABLED` | `true` / `false` | Optional; defaults on when wallets are enabled |

`CIRCLE_API_KEY` is sent verbatim as `Authorization: Bearer <key>`. There is no base64 or HMAC layer.

### Circle Mint

| Variable | Format | Required when |
| --- | --- | --- |
| `CIRCLE_MINT_API_KEY` | Circle Mint API key (`Bearer` value, no Wallets prefix) | Mint is enabled |
| `CIRCLE_MINT_ENABLED` | `true` | Enables read-only balances/instructions |
| `CIRCLE_MINT_REDEMPTIONS_ENABLED` | `true` | Enables the treasury redemption helper |

Mint is a **separate account product**. Do not point it at a Wallets key and assume it works.

### Other

| Variable | Purpose |
| --- | --- |
| `CRON_SECRET` | Bearer secret for `/api/cron/circle-reconcile` |
| `DAMFI_ADMIN_EMAILS` | Administration allowlist (falls back to `DAMFI_INTERNAL_EMAILS`) |
| `APP_URL`, `COOKIE_SECURE` | Application origin and secure cookies |

## Entity secret

1. Generate a 32-byte secret and register it in the Circle Console.
2. Store the recovery file offline, separately from the secret. It is the only reset mechanism.
3. On every mutating request, call the official
   `@circle-fin/developer-controlled-wallets@10.8.1` `generateEntitySecretCiphertext` helper. It fetches Circle's public
   key and returns a fresh RSA-OAEP/SHA-256 ciphertext, which is sent as `entitySecretCiphertext` in the body.
4. Never reuse or cache a ciphertext; each is single-use.
5. No ciphertext was generated during this pre-API phase.

The integration is in `src/lib/circle/entity-secret.ts`. Production uses the SDK. Tests inject a ciphertext provider only
when `NODE_ENV !== "production"`, so no test contacts Circle.

## Startup validation

`validateCircleEnv()` runs from `src/instrumentation.ts` before requests are served. It fails closed when:

- `CIRCLE_ENV` is not `sandbox` or `production`;
- a credential is present but `CIRCLE_ENV` is missing;
- the Wallets key prefix does not match the environment;
- the entity secret is not 64 hex characters;
- the wallet set id is not a UUID;
- `CIRCLE_WALLETS_ENABLED` is true without a key and entity secret;
- `CIRCLE_MINT_ENABLED` is true without a Mint key.

It never prints a credential. `node scripts/verify-env.mjs` exercises each case in a fresh process.

## Server-only rule

No Circle module is imported by a client component. Only derived, non-secret capability flags and public wallet addresses
cross the server boundary. Wallet addresses are public by nature; keys, ciphertext, entity secret, recovery file, signed
headers and provider payloads never reach the browser.

## Environment isolation

- There is no silent sandbox/production fallback.
- The Wallets host is shared, so the key prefix is the environment boundary. A mismatched prefix stops startup.
- Mint uses distinct hosts; the environment object selects the host.
- Tokens and chain codes are selected from the same environment object, preventing a testnet token id from being sent to
  mainnet.
- The database stores the environment with each Circle record.

## Operator switches

Credentials being present is not enablement. A new deployment with valid credentials still has `CIRCLE_WALLETS_ENABLED=false`
until an operator opts in. This prevents an accidental production launch after copying a secret file.

## Testing transport override

`setCircleFetchForTesting()` is available only when `NODE_ENV !== "production"`. It lets tests inject a fake transport for the
exact REST contract. Production throws if anything attempts to install an override.


## Additional activation gates (2026-12-11)

| Variable | Effect |
| --- | --- |
| `CIRCLE_ACTIVATION_ENABLED` | Required before production Wallets/Mint and before any external probe |
| `CIRCLE_WALLETS_ACCOUNT_APPROVED` | Required for production Wallets enablement; records account approval |
| `CIRCLE_MINT_ACCOUNT_APPROVED` | Required before Mint can be enabled |
| `CIRCLE_GAS_STATION_ENABLED` | Records that a Gas Station policy exists per EVM chain |
| `CIRCLE_EMERGENCY_DISABLED` | Stops new Circle operations without deleting evidence |
| `CIRCLE_EXTERNAL_PROBES_ENABLED` | Allows authenticated probes; off in this phase and requires activation |
| `CIRCLE_WEBHOOK_ENDPOINT` | Optional absolute endpoint override; defaults to `${APP_URL}/api/webhooks/circle` |
| `CIRCLE_REQUEST_TIMEOUT_MS` / `CIRCLE_GET_RETRY_ATTEMPTS` | Transport bounds consumed by the client |
| `CIRCLE_CREDENTIALS_ROTATED_AT` | Rotation metadata shown to admins |

There is no database-backed secret store and no secret-editing admin field. Credentials must come from the deployment
environment or an approved secret manager.
