# Testing

## Layers

| Layer | Command | Requires |
| --- | --- | --- |
| Unit | `npm run test:unit` | Node only |
| Integration (isolated DB) | `TEST_DATABASE_URL=… npm run test:integration` | PostgreSQL, `damfi_circle_test` |
| All Circle tests | `TEST_DATABASE_URL=… npm run verify:circle` | Both |
| Environment contract | `npm run verify:env` | Node only |
| Build | `npm run typecheck && npm run lint && npm run build` | Node |
| End-to-end | `npm run test:e2e` | A running app and test accounts |
| Ledger invariants | `npm run verify:ledger` | The app database |

## Unit coverage

`tests/unit/`:

- `decimal.test.ts` — exact parsing/formatting, no float, 6/8-decimal boundaries, percentage rounding.
- `circle-catalog.test.ts` — chain codes, token ids per environment, network resolution, address/amount validation.
- `circle-client.test.ts` — bearer header, request id, query/body, GET retry, POST no-retry, error mapping.
- `entity-secret.test.ts` — RSA-OAEP SHA-256 ciphertext decrypts to the exact 32 bytes; fresh ciphertext per call.
- `circle-webhook.test.ts` — valid signature, tampered body, wrong key, cached key, v2 envelope validation.

## Integration coverage

`tests/integration/circle-ledger.test.ts` runs against an isolated database and a mocked Circle transport. It proves:

- a `COMPLETE` inbound deposit credits exactly once and a repeat is a duplicate;
- a destination that does not match the wallet is ignored with no ledger row;
- a withdrawal reserves principal + fee, submits, and settles with exact account balances;
- a definitive Circle rejection releases the reservation and restores the balance;
- wallet ownership rejects another customer;
- journals balance per currency.

It is skipped when `TEST_DATABASE_URL` is not set, so a normal test run cannot touch the development database.

## What is mocked vs real

| Claim | Evidence |
| --- | --- |
| REST request shape, auth header, retry policy | Mocked transport unit tests |
| Entity-secret encryption | Generated RSA key pair; decryption proves format |
| Webhook signature verification | Generated EC P-256 key; real `crypto.verify` |
| Deposit/withdrawal ledger accounting | Real PostgreSQL, mocked Circle transport |
| Circle API acceptance | **Not verified** — no Circle credentials |
| Wallet/address creation on Circle | **Not verified** — no Circle credentials |
| Webhook delivery from Circle | **Not verified** — no subscription or credentials |
| Gas Station sponsorship | **Not verified** — no account/policy |
| Circle Mint balances/instructions | **Not verified** — no Mint credentials |
| CPN | Not implemented; not tested |

No test claims a live Circle operation. No production funds were used. No live transaction was submitted.

## Running

```bash
# Unit
npm run test:unit

# Isolated integration database (created from a verified backup clone)
createdb ... damfi_circle_test
TEST_DATABASE_URL=postgresql://.../damfi_circle_test npm run test:integration

# Everything Circle
TEST_DATABASE_URL=postgresql://.../damfi_circle_test npm run verify:circle
```

The integration suite truncates only its own isolated database before each test. Never point `TEST_DATABASE_URL` at a
database that contains customer data.
