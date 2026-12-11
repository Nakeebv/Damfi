# Gas Station

## Documented capability

Gas Station sponsors gas for Circle Wallet transactions.

- EVM: implemented as an ERC-4337 paymaster; the wallet must be a **Smart Contract Account (SCA)**.
- Solana: fee-payer wallets, a different mechanism.
- A policy is created and activated in the **Circle Console**, one per network. A default policy can sponsor everything.
- No policy id is passed in Wallets API requests; Circle sponsors after a policy is set.
- Billing is invoiced by Circle (documented processing fee and payment terms). Policy activation can pause on non-payment.
- Gas Station failures surface as `PAYMASTER_*` `errorReason` values on the transaction.

Official references (verified 2026-12-10):

- <https://developers.circle.com/wallets/gas-station>
- <https://developers.circle.com/wallets/gas-station/billing>
- <https://developers.circle.com/wallets/gas-station/policy-management>

## DamFi implementation

| Item | Status |
| --- | --- |
| EVM wallet account type | **Implemented** — DamFi creates SCA wallets on EVM |
| Solana wallet account type | EOA (Circle does not support SCA on Solana) |
| Policy creation | **Not implemented** — Console operation |
| Policy presence acknowledgement | `CIRCLE_GAS_STATION_ENABLED` (operator flag) |
| Gas Station API field | None; Circle applies the policy |
| Readiness check | Implemented; warns when no acknowledgement is recorded |
| Live policy verification | **Not attempted** |
| Gas Station policy eligibility | Account-specific; unverified |

## Why it matters

A USDC-only EVM wallet with no native gas and no Gas Station policy cannot broadcast an outbound transfer. The readiness
service reports this as a blocker/non-configured capability rather than pretending withdrawals are operationally ready.

## Setup dependency

1. Confirm the Circle account can use Gas Station.
2. Create a policy in Console for each EVM network DamFi enables.
3. Fund the Circle billing method and accept the documented billing terms.
4. Set `CIRCLE_GAS_STATION_ENABLED=true` only after the policies exist.
5. Verify a sponsored transaction in the controlled activation phase.

## Limitations

- DamFi does not manage policies through an API.
- No policy id or sponsorship guarantee is stored.
- A policy can be paused for billing; readiness cannot detect that without an external probe.
- Solana uses a different mechanism; do not describe it as an ERC-4337 paymaster.

## Current status

`IMPLEMENTED_NOT_CONFIGURED` / `REQUIRES_CIRCLE_APPROVAL` depending on the account and flag state. No policy exists in this
checkout and no sponsored transaction has been attempted.
