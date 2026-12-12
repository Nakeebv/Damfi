# Blockchain transaction tracking

## Scope

`src/lib/chains` tracks the chain lifecycle of Circle-known incoming deposits and treasury withdrawals independently of Circle's provider state.

Stored on `circle_transactions` (migration 0013):

- `chain_state`: pending, included, confirming, finalized, failed, reorged
- block number, block hash, confirmations, required confirmations
- Solana slot and commitment
- gas used and fee
- USDC Transfer log index
- last chain observation and raw chain evidence
- chain failure reason

Circle state remains in `circle_transactions.state`; chain observations never overwrite it.

## Providers

- **EVM:** `EtherscanV2Provider` for transaction, receipt and block height when `ETHERSCAN_API_KEY` is configured; otherwise `JsonRpcEvmProvider` against configured public RPC endpoints.
- **Solana:** JSON-RPC `getTransaction`, `getSignatureStatuses`, `getSlot`; commitment levels are stored rather than EVM confirmations.
- USDC contracts/mints come from the existing Circle catalog by environment and network.
- Explorer URLs use the existing verified network configuration and are only returned when a hash exists.

## Confirmation rule

For EVM:

```
confirmations = latestBlock - inclusionBlock + 1
```

Required confirmations are explicit network policy:

- Ethereum / Base / Arbitrum / Optimism: 12
- Polygon: 32
- Solana: finalized commitment

`COMPLETE` from Circle remains a separate provider state. Chain finality does not mutate the customer ledger.

## Polling

- `runChainTracking()` processes up to 100 non-finalized transaction rows.
- A database advisory lock prevents overlapping runs across application instances.
- Rows are checked at most every 30 seconds.
- Finalized rows are skipped.
- Provider errors update `chain_failure_reason` and retry later without replacing the last valid observation.
- Reorg detection covers missing receipts and changed block hashes.
- Cron: `POST /api/cron/chain-tracker` with `CRON_SECRET`; the existing Circle reconciliation cron also runs a tracking pass.
- Admin: `/admin/circle/tracking` and `POST /api/admin/circle/tracking`.

## Actual evidence

Using the real Base Sepolia and Ethereum Sepolia transactions created by the treasury withdrawal tests:

- Ethereum withdrawal: block `12322542`, `257` confirmations, `12` required, finalized; USDC Transfer log index `19`.
- Base treasury withdrawal: block `70795468`, finalized.
- Customer API returns block, confirmations, finality, hash and explorer URL.

Etherscan V2 support is implemented but the current environment has no `ETHERSCAN_API_KEY`; actual observations used the JSON-RPC fallback. Solana RPC support is implemented but no Solana transaction was available for live verification.
