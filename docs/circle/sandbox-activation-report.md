# Noah and Circle sandbox activation report

**Date:** 2026-12-11
**Branch:** `migration/circle-infrastructure`
**Baseline HEAD:** `51ce9e9cc6eaf8a2f74d2482fdb6a248856c19a3`
**Database target:** local PostgreSQL `127.0.0.1/damfi` (not production)

## Outcome

| Area | Verdict |
| --- | --- |
| Noah read-only connectivity | **PASS** (actual sandbox responses) |
| Noah customer status | **PASS** (authorized mapped customer Approved) |
| Noah payout channel discovery | **PASS** (2 customer-scoped channels returned) |
| Noah USD virtual-account creation | **BLOCKED** (settlement semantics unresolved) |
| Noah fiat deposit processing | **PARTIAL** (code/isolated tests pass; no live deposit) |
| Noah payout quote/execution | **UNAVAILABLE** (crypto-funded sell path closed under fiat-only ownership) |
| Circle read-only verification | **BLOCKED** (exposed key not rotated) |
| Circle wallet creation/deposits/withdrawals | **BLOCKED** (activation gates closed) |
| Shared ledger | **PASS** (automated invariants) |
| Conversion | **UNAVAILABLE** (no bridge) |

No Noah mutation, Circle request, wallet creation, payout, webhook registration or fund movement was performed.

## Noah configuration validation

- `NOAH_ENV=sandbox`.
- API key present with `apikey_sandbox_` prefix; base URL default `https://api.sandbox.noah.com/v1`.
- Signing private key absent. The previous provider evidence says this sandbox key was used without a signing public key; if
  Noah attaches one, `NOAH_SIGNING_PRIVATE_KEY` becomes mandatory.
- Webhook public-key override absent; the published sandbox key is used.
- `NOAH_DEPOSIT_NETWORK=Base`.
- `NOAH_SETTLEMENT_ADDRESS` is present but is the repository placeholder; the route rejects it.
- `NOAH_CUSTOMER_FIAT_ACCOUNTS_CONFIRMED=false`; the UI/route remain closed until Noah confirms a customer fiat-balance
  product rather than an on-ramp.
- `APP_URL` is HTTP local, so hosted KYC cannot start locally.

## Noah read-only evidence

Actual requests through `src/lib/noah.ts` (no mutation):

| Check | Result |
| --- | --- |
| `GET /channels/sell/countries` | HTTP 200; 250 country keys |
| `GET /balances` (business) | HTTP 200; 0 balance entries |
| `GET /customers/{mappedCustomerID}` | HTTP 200; verification status `Approved`; 2 entity checks |
| `GET /channels/sell` (US/USD, mapped customer) | HTTP 200; 2 channels: `BankFedwire`, `BankAch` |

No provider IDs, customer IDs, balances or credentials are reproduced here.

## Settlement-address finding

`NOAH_SETTLEMENT_ADDRESS` is consumed only by
`POST /workflows/bank-deposit-to-onchain-address` as `DestinationAddress`. The repository's authoritative Noah
documentation states this workflow creates a virtual bank account whose fiat deposits are **converted to crypto at a
platform-controlled destination address**. It is not a customer fiat-balance settlement account.

Therefore:

- The placeholder must never be sent to Noah.
- Supplying an arbitrary or Circle address would misroute funds.
- Using this workflow while crediting the customer's USD ledger would misrepresent an on-ramp conversion as a bank USD
  balance.
- The existing `/api/receive/accounts` route is hard-blocked while the settlement address is unusable.
- **BLOCKED action:** obtain from Noah either (a) the documented customer-fiat virtual-account product that credits a
  customer fiat balance, or (b) explicit confirmation that this on-ramp is the intended product, plus the real
  platform-controlled Base/USDC settlement address and its ownership/accounting treatment. Do not create the account before
  that decision, and do not set `NOAH_CUSTOMER_FIAT_ACCOUNTS_CONFIRMED=true` without it.

## Noah USD account / payout tests

Not performed because the required settlement/account product semantics are unresolved. No virtual account was created and
no payout quote or submission was attempted. The mapped test customer is approved, but business balances are zero and the
customer's fiat-account path is not proven.

## Circle

The Circle API key in `.env` remains the previously exposed key; its hash is unchanged. It was not used. The Entity Secret
was not reset or rotated. `CIRCLE_WALLETS_ENABLED`, `CIRCLE_ACTIVATION_ENABLED`, `CIRCLE_EXTERNAL_PROBES_ENABLED` and
`CIRCLE_READONLY_VERIFICATION_PASSED` remain false.

No `/verify:circle-readonly` run was performed against the exposed key. The user must rotate the key in Circle Console and
update only the ignored `.env`; then run:

```bash
CIRCLE_READONLY_VERIFY=1 npm run verify:circle-readonly
```

## Ledger and database

- Existing double-entry invariants pass; historical rows are unchanged.
- Noah fiat webhook tests prove settled credit, duplicate rejection, failed-no-credit and provider customer mapping against
  an isolated database.
- Circle deposit/withdrawal tests pass against mocked transport.
- No cross-provider conversion or direct balance mutation was introduced.

## Required next actions

1. **Noah:** resolve the virtual-account product question with Noah before any account creation; obtain the correct
   destination/ownership decision and real settlement address if the on-ramp is intended.
2. **Noah:** provide an authorized, funded sandbox payout path before quote/execution verification.
3. **Circle:** rotate the exposed sandbox API key, update `.env`, run the read-only verification, confirm wallet-set access,
   then separately authorize wallet creation.
4. Keep Exchange unavailable.
