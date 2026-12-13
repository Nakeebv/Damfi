# Provider integration standard

## Circle

Execution and custody provider for supported wallets, deposits, transfers and provider transaction state. Circle `COMPLETE` is not replaced by chain observation.

## Chain observation

Chainstack is the primary independent EVM RPC when configured; Etherscan V2 and the configured public RPC are fallbacks. Chain observation records source, block/receipt, confirmations and errors separately from Circle state.

## Noah

Fiat-only and capability-gated. Current Noah Global Payout is crypto-to-fiat, not USD-ledger-to-USD-bank; USD payouts remain unavailable. Current fiat account workflow is an on-ramp, not a customer USD balance product.

## Rules

- No provider capability is advertised without configuration and verification.
- Failover never retries financial execution.
- Provider disagreements are recorded, not silently resolved.
- Provider balances never replace ledger balances.
