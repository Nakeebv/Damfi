# Treasury-funded Circle withdrawals

## Model

DamFi customers hold a ledger claim in USDC. Circle withdrawals are funded by a registered, network-specific DamFi treasury wallet, never by a customer's individual Circle wallet.

```
customer ledger balance -> customer reservation -> registered treasury -> Circle transfer -> destination
```

A customer wallet with zero USDC is valid when the treasury for that exact environment, blockchain and asset has liquidity.

## Registry

`circle_treasuries` (migration 0012) stores:

- environment, blockchain, network and asset
- Circle token ID
- linked `circle_wallets` record, Circle wallet ID and address
- active / inactive / restricted status
- deterministic priority
- registration and verification audit fields

Only an authorized admin can register an existing developer-controlled Circle wallet. Registration checks the provider wallet, network, address, custody type, live state and USDC token metadata. A customer-owned wallet is rejected.

## Liquidity and concurrency

`src/lib/circle/treasury.ts` is the single liquidity service.

- Provider USDC balance is read from Circle.
- Committed exposure is the principal of withdrawals in `awaiting_approval`, `approved`, `submitting`, `submitted` or `submission_uncertain` for that treasury.
- Available = provider balance − committed exposure.
- A Postgres advisory transaction lock serializes capacity checks for the same treasury across application instances.
- Customer funds are not reserved until treasury capacity passes.
- A customer wallet is never selected as a fallback.

## Execution

- Withdrawal creation resolves one active treasury for the exact environment, blockchain and asset.
- The treasury is revalidated inside the reservation transaction.
- The customer principal plus DamFi fee is reserved through the existing ledger.
- Admin approval is preserved.
- Execution submits `walletId = treasury.circleWalletId`.
- Provider state is checked against the treasury wallet ID.
- Only COMPLETE settles. Definitive failure releases. Uncertain outcomes stay reserved.
- The recipient receives the principal, not the DamFi fee.

## Operations

`/admin/circle/liquidity` shows registered treasuries, actual provider balances, committed exposure, available liquidity, status controls, unresolved executions and recent completed provider transactions. Registration and status changes are audited.

## Actual sandbox verification

Base Sepolia and Ethereum Sepolia treasury wallets were registered and funded. Both withdrawals completed with the treasury as provider source:

- Base: `d64d1c7b-84e9-5f52-bcc1-24ebf9a9b506`, source `6c17715e…`, 1.00 USDC, COMPLETE.
- Ethereum: `2e372b9b-2eeb-5ac1-8576-24fd7e9093f6`, source `13367fde…`, 1.00 USDC, COMPLETE.
- Ethereum customer wallet held 0 USDC while its 20 USDC treasury funded the withdrawal.
- Ethereum recipient on-chain USDC balance increased by 1.00.
- Customer ledger debited 1.03 (1.00 principal + 0.03 DamFi fee) for each test.
