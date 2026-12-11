# Circle credential inventory

**Date:** 2026-12-11
**Branch:** `migration/circle-infrastructure`
**Rule:** this document records variable names, locations, presence, lengths, masked prefixes and format checks only. No
credential value, Entity Secret, recovery phrase or key material is reproduced here.

## Current local environment (`.env`, gitignored)

| Variable | Status | Masked / format | Source | Notes |
| --- | --- | --- | --- | --- |
| `DATABASE_URL` | Present | local PostgreSQL | existing DamFi config | Not printed |
| `APP_URL` | Present | local origin | existing | Used to derive webhook URL |
| `NEXT_PUBLIC_APP_URL` | Present | local origin | existing | Public |
| `COOKIE_SECURE` | Present | `false` | existing | Must be true in production |
| `DAMFI_INTERNAL_EMAILS` | Present | local admin email | existing | Internal surface allowlist |
| `DAMFI_ALLOW_SANDBOX_FUNDING` | Present | `true` | legacy | No current code reads it |
| `CIRCLE_ENV` | **Present** | `sandbox` | reconciled | Selected testnet |
| `CIRCLE_API_KEY` | **Present** | `TEST_API_KEY:…`, 78 chars, 3 segments | current template working tree | Format valid; copied to `.env` |
| `CIRCLE_ENTITY_SECRET` | **Present** | 64 hex chars, decodes to 32 bytes | `GlobalFinance/apps/api/.env` | Format valid; association with the chosen API key unverified |
| `CIRCLE_WALLET_SET_ID` | **Present** | UUID `34a1c695…` | same old project | Recovered; ownership/account association unverified |
| `CIRCLE_MINT_API_KEY` | **Present** | `SAND_API_KEY:…`, 78 chars, 3 segments | same old project | Recovered; Mint remains disabled/unapproved |
| `CIRCLE_WALLETS_ENABLED` | Present | `false` | reconciled | Prevents any provider mutation |
| `CIRCLE_WITHDRAWALS_ENABLED` | Absent | defaults off while wallets disabled | — | — |
| `CIRCLE_WALLETS_ACCOUNT_APPROVED` | Present | `false` | reconciled | No approval evidence |
| `CIRCLE_GAS_STATION_ENABLED` | Present | `false` | reconciled | No policy acknowledgement |
| `CIRCLE_MINT_ENABLED` | Present | `false` | reconciled | No activation |
| `CIRCLE_MINT_ACCOUNT_APPROVED` | Present | `false` | reconciled | No Mint approval |
| `CIRCLE_MINT_REDEMPTIONS_ENABLED` | Absent | defaults false | — | — |
| `CIRCLE_ACTIVATION_ENABLED` | Present | `false` | reconciled | Pre-API phase |
| `CIRCLE_EXTERNAL_PROBES_ENABLED` | Present | `false` | reconciled | No API calls |
| `CIRCLE_EMERGENCY_DISABLED` | Present | `false` | reconciled | Normal local state |
| `CIRCLE_WEBHOOK_ENDPOINT` | Absent | derived from `APP_URL` | — | Local HTTP is sandbox-only |
| `CIRCLE_CPN_*` | Absent | — | — | No CPN access |
| `CRON_SECRET` | Absent | — | — | Scheduled reconciliation blocked |
| `NEXT_PUBLIC_CIRCLE_CLIENT_KEY` | Absent | — | — | Deliberately not copied; no role |
| `NOAH_API_KEY` | Present | legacy, 59 chars | historical | Not read by active code |
| `NOAH_ENV` | Present | `sandbox` | historical | Not read |
| `NOAH_SETTLEMENT_ADDRESS` | Present | placeholder-looking address | historical | Not read |
| `NOAH_DEPOSIT_NETWORK` | Present | `Base` | historical | Not read |

The local `.env` was backed up before modification as `backups/env-before-circle-recovery-<timestamp>` (gitignored).

## Recovered from old project environments

| Variable | Location | Status | Format | Decision |
| --- | --- | --- | --- | --- |
| `CIRCLE_API_KEY` | `GlobalFinance/.env`, `GlobalFinance/apps/api/.env`, `GlobalFinance2/apps/api/.env` | Present | `TEST_API_KEY:…`, 78 chars | **Not used.** Different key from the current template key; retained in the old project |
| `CIRCLE_API_KEY` | current `.env.example` working-tree edit | Present | `TEST_API_KEY:…`, 78 chars | **Used.** Copied to `.env`; template scrubbed |
| `CIRCLE_ENTITY_SECRET` | `GlobalFinance/apps/api/.env` | Present | 64 hex, valid 32 bytes | **Copied to `.env`.** Account association unverified |
| `CIRCLE_WALLET_SET_ID` | `GlobalFinance/apps/api/.env` | Present | UUID | **Copied to `.env`.** Account association unverified |
| `CIRCLE_MINT_API_KEY` | `GlobalFinance/apps/api/.env` | Present | `SAND_API_KEY:…`, 78 chars, 3 segments | **Copied to `.env`, disabled.** No Mint approval |
| `NEXT_PUBLIC_CIRCLE_CLIENT_KEY` | `GlobalFinance/.env`, `GlobalFinance2/.env`, `GlobalFinance2/apps/dashboard/.env.local` | Present | `KIT_KEY:f484…`, 73 chars | **Not copied.** Legacy Kit key; no server or current client role |
| `CIRCLE_WEBHOOK_SECRET` | old project | Empty | — | Not required by current v2 public-key verification |
| `CIRCLE_WEBHOOK_IPS` | old project | Present | IP list | Not copied; optional proxy allowlist |
| `CIRCLE_ENVIRONMENT` | old project | Present | `sandbox` | Renamed to `CIRCLE_ENV` in DamFi |
| `CIRCLE_API_URL` | old project | Present | sandbox host | Not used; see reconciliation |
| `CIRCLE_BLOCKCHAIN` | old project | Present | `ETH-SEPOLIA` | Not used; DamFi has a per-network catalogue |
| `CIRCLE_CARD_API_KEY` | old project | Empty | — | No card product |

### Entity Secret availability

- **Available locally: yes**, at the old project path above, and now copied into the gitignored DamFi `.env`.
- Format: 64 hexadecimal characters, valid 32-byte length. Contents were not displayed or logged.
- **Recovery file: not found.** No Circle entity-secret recovery file was located in the accessible project folders. The
  unrelated `Noah Recovery Phrase.txt` under `Downloads` was not opened and is not a Circle recovery file.
- No Entity Secret was generated, reset or rotated in this task.

### Client key (`kit_key`) role

The recovered `NEXT_PUBLIC_CIRCLE_CLIENT_KEY` begins `KIT_KEY:` and is 73 characters. It is a legacy Circle **Kit key**, not
a Wallets server API key and not an Entity Secret. DamFi's developer-controlled wallet architecture uses only the
server-side API key and Entity Secret. The Kit key:

- is **not** copied into `CIRCLE_API_KEY`;
- is **not** read by any current module;
- would be browser-exposed under its `NEXT_PUBLIC_` name;
- has **no valid role** in the current implementation.

## Rotation status (2026-12-11)

The exposed testnet API key is **still present unchanged** in the local `.env`. It was not used for any Circle request. The
sandbox verification is blocked until the user rotates it in Circle Console and updates only the gitignored `.env`. See
[sandbox-credential-verification.md](./sandbox-credential-verification.md).

## Credentials still missing

| Item | Status |
| --- | --- |
| Confirmed pairing of current API key ↔ recovered Entity Secret | **Unverified** (requires an approved API call) |
| Circle entity-secret recovery file | **Missing** |
| Circle Wallets account approval | **Missing / not recorded** |
| Gas Station policy / billing approval | **Missing** |
| Circle Mint approval and verified bank account | **Missing** |
| CPN onboarding / CPN keys / enabled routes | **Missing** |
| Production API key and activation authorization | **Missing** |
| Webhook subscription | **Not registered** |
| Funded treasury wallets | **None** |
| `CRON_SECRET` | **Missing locally** |

## Security finding and remediation

A real-looking `TEST_API_KEY` had been written into the tracked templates `.env.example` and `.env.local.example` in the
working tree (not in Git). It was:

1. removed from both templates and the explanatory comment;
2. preserved only in the gitignored `.env`;
3. verified absent from all tracked files (`git grep` returns zero matches);
4. verified absent from all commits (`git log --all -S` returns zero commits).

The credential should still be rotated if the working tree, editor history or shell history was shared outside this machine.
The Entity Secret was not exposed in templates, reports or logs. No secret value is printed in this report.

## Other providers and integrations

- **Noah:** `NOAH_*` variables remain in `.env` as historical configuration. Active code does not read them; Noah database
  columns are retained for audit. Do not delete solely to satisfy a search.
- **Blockradar:** configuration and keys exist under a separate Desktop project
  (`blockradar-wallet-ui-development copy`). There is no Blockradar dependency in the current repository.
- **Email/storage/KYC/Redis/JWT:** old GlobalFinance `.env` contains unrelated Resend/Cloudinary/Google/Redis/JWT settings.
  They are not part of DamFi and were not migrated.
- **CI/deployment:** the current repository has no CI workflow, Dockerfile or Vercel/Wrangler config that references Circle
  variables. Configuration is deployment-environment driven.

## Handling rules

- Never print, copy into documentation, commit or paste a credential into an issue.
- `CIRCLE_API_KEY`, `CIRCLE_ENTITY_SECRET` and `CIRCLE_MINT_API_KEY` remain server-side only.
- `CIRCLE_WALLETS_ENABLED`, activation and external probes remain false until a separately authorized activation phase.
