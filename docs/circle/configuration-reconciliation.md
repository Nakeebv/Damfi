# Circle configuration reconciliation

**Date:** 2026-12-11
**Scope:** reconcile the old Circle project configuration with the current DamFi implementation. No Circle request was made.

## Sources inspected

- Current `.env`, `.env.example`, `.env.local.example`.
- `src/lib/circle/config.ts`, `runtime.ts`, `entity-secret.ts`, `catalog.ts`, `readiness.ts`.
- Old project `GlobalFinance` and `GlobalFinance2` environment files and Circle client code.
- `blockradar-wallet-ui-development copy` (separate old project).
- Git history for `.env` (never tracked) and the recovered key (no commits).
- Current code's `process.env` inventory; no CI/deployment files reference Circle variables.

## Variable mapping

| Old project variable | Current DamFi variable | Decision |
| --- | --- | --- |
| `CIRCLE_ENVIRONMENT=sandbox` | `CIRCLE_ENV=sandbox` | Renamed; current loader requires `CIRCLE_ENV` |
| `CIRCLE_API_KEY` | `CIRCLE_API_KEY` | Same semantic; the current working-tree key is used, old key retained in old project |
| `CIRCLE_ENTITY_SECRET` | `CIRCLE_ENTITY_SECRET` | Recovered from old project and copied to local `.env`; no regeneration |
| `CIRCLE_WALLET_SET_ID` | `CIRCLE_WALLET_SET_ID` | Recovered UUID copied to local `.env` |
| `CIRCLE_MINT_API_KEY` | `CIRCLE_MINT_API_KEY` | Recovered and copied, but Mint disabled and unapproved |
| `CIRCLE_API_URL` | Wallets/Mint base URLs in code | **Not used.** Old value points at the Mint sandbox host, not the Wallets host |
| `CIRCLE_BLOCKCHAIN` | Per-network catalogue | **Not used.** A single blockchain is wrong for a multi-network wallet catalogue |
| `CIRCLE_WEBHOOK_SECRET` | — | **Not used.** Circle v2 uses ECDSA public-key verification, not a shared secret |
| `CIRCLE_WEBHOOK_IPS` | — | **Not used by code.** Optional proxy allowlist only |
| `CIRCLE_CARD_API_KEY` | — | **Not used.** No card product |
| `NEXT_PUBLIC_CIRCLE_CLIENT_KEY` (`KIT_KEY:…`) | — | **Not used.** Legacy Kit key; no role in server-side developer-controlled wallets |
| `CIRCLE_WALLETS_ENABLED` | same | Explicit local switch; kept false |
| `CIRCLE_WALLETS_ACCOUNT_APPROVED` | same | New explicit approval record; false |
| `CIRCLE_GAS_STATION_ENABLED` | same | New operator acknowledgement; false |
| `CIRCLE_MINT_ACCOUNT_APPROVED` | same | New approval gate; false |
| `CIRCLE_ACTIVATION_ENABLED` | same | New activation gate; false |
| `CIRCLE_EXTERNAL_PROBES_ENABLED` | same | New probe gate; false |
| `CIRCLE_EMERGENCY_DISABLED` | same | New stop switch; false |
| `CIRCLE_WEBHOOK_ENDPOINT` | same | Optional; derived from `APP_URL` |

## Host and environment correction

The old project set `CIRCLE_API_URL=https://api-sandbox.circle.com`. That host is documented for **Circle Mint sandbox**, not
the Wallets API. Circle Wallets uses `https://api.circle.com` for both testnet and mainnet, with the API-key prefix selecting
the environment. DamFi therefore:

- fixes the Wallets client to `https://api.circle.com`;
- derives the Mint host (`api-sandbox.circle.com` or `api.circle.com`) from `CIRCLE_ENV`;
- rejects a Wallets key whose prefix does not match the selected environment;
- never falls back between environments.

## API key reconciliation

Two distinct testnet keys exist:

| Candidate | Location | Masked format | Status |
| --- | --- | --- | --- |
| Current key | current `.env.example` working-tree edit, copied to `.env` | `TEST_API_KEY:…` (78 chars) | **Selected** |
| Old project key | `GlobalFinance/apps/api/.env` and copies | `TEST_API_KEY:…` (78 chars) | Retained in old project; not copied |

The keys are different (verified by SHA-256 comparison; no value displayed). The Entity Secret is account-scoped, not
key-scoped, so a newly created key in the *same Circle account* can use the recovered Entity Secret. That pairing cannot be
proven without an approved API call. If activation returns an entity-secret/key mismatch, switch to the old key pair rather
than regenerating the Entity Secret.

## Wallet set reconciliation

The recovered UUID is configured as `CIRCLE_WALLET_SET_ID`. It is a provider identifier, not a secret. Its association with
the selected API key/entity is unverified. No new wallet set was created.

## Entity Secret and SDK

The old project depended on `@circle-fin/developer-controlled-wallets` but the package was not installed in its
`node_modules`. DamFi now installs **`@circle-fin/developer-controlled-wallets@10.8.1`** and uses its standalone
`generateEntitySecretCiphertext({ apiKey, entitySecret, baseUrl })` for sensitive requests.

Changes:

- the custom RSA-OAEP implementation was removed from the live path;
- the SDK fetches Circle's public key and returns a fresh single-use ciphertext per call;
- a test-only ciphertext provider is injectable only when `NODE_ENV !== "production"`;
- readiness never invokes the SDK path;
- no ciphertext was generated in this task.

## Mint reconciliation

The old project used `CIRCLE_MINT_API_KEY` with a `SAND_API_KEY:` prefix (3 segments, 78 chars). DamFi copies it to the local
`.env` but keeps:

```
CIRCLE_MINT_ENABLED=false
CIRCLE_MINT_ACCOUNT_APPROVED=false
```

Mint uses a separate host and institutional approval. The recovered key is not proof of approval and no Mint call was made.

## CPN reconciliation

No CPN key, onboarding record or enabled-route data exists in any accessible environment. CPN remains
`REQUIRES_CIRCLE_APPROVAL`, with no payout route and no NGN capability. The old project did not contain CPN configuration.

## Webhook reconciliation

No `CIRCLE_WEBHOOK_SECRET` value exists. DamFi does not need one: Circle v2 signs the raw body with ECDSA-SHA256 and the
public key is fetched by `X-Circle-Key-Id`. No subscription is registered. The local derived endpoint is HTTP because
`APP_URL` is local; production requires HTTPS.

## Public vs server credentials

- `CIRCLE_API_KEY`, `CIRCLE_ENTITY_SECRET`, `CIRCLE_MINT_API_KEY`: server-only, never `NEXT_PUBLIC_`.
- No client key is configured. `NEXT_PUBLIC_CIRCLE_CLIENT_KEY`/`KIT_KEY` is not used; it is a legacy Kit key and would be
  browser-visible if added.
- The readiness/admin surfaces expose presence booleans only.

## Current local state

- Credentials present: Wallets key, Entity Secret, Mint key.
- Wallet set configured: yes (unverified association).
- Wallets enabled: **no**.
- Activation/probes: **no**.
- Approvals: **no**.
- Approvals, recovery file, webhook subscription and treasury funding remain blockers.
- Readiness is expected to report credentials present but configuration incomplete, external verification not attempted.

## Security cleanup

A real test key had been written into tracked templates in the working tree. It was removed from templates and preserved only
in gitignored `.env`. It was never committed and is absent from Git history. See
[credential-inventory.md](./credential-inventory.md).
