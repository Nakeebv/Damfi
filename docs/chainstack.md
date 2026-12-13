# Chainstack blockchain provider

## Status

Chainstack integration is implemented. **No Chainstack RPC endpoint or credential exists in this environment**, so live Chainstack verification is BLOCKED. The existing independent JSON-RPC fallback was used for real observations.

## Configuration

Server-only environment variables:

- `CHAINSTACK_ETHEREUM_MAINNET_RPC_URL`
- `CHAINSTACK_ETHEREUM_SEPOLIA_RPC_URL`
- `CHAINSTACK_BASE_MAINNET_RPC_URL`
- `CHAINSTACK_BASE_SEPOLIA_RPC_URL`
- `CHAINSTACK_ARBITRUM_MAINNET_RPC_URL`
- `CHAINSTACK_ARBITRUM_SEPOLIA_RPC_URL`
- `CHAINSTACK_OPTIMISM_MAINNET_RPC_URL`
- `CHAINSTACK_OPTIMISM_SEPOLIA_RPC_URL`
- `CHAINSTACK_POLYGON_MAINNET_RPC_URL`
- `CHAINSTACK_POLYGON_AMOY_RPC_URL`

Only HTTPS URLs without embedded credentials are accepted. URLs are never rendered in admin or sent to the browser.

## Provider order

1. Chainstack RPC when configured.
2. Etherscan V2 when `ETHERSCAN_API_KEY` is configured.
3. Existing public JSON-RPC endpoint.

The `FailoverEvmProvider` applies bounded provider attempts and opens a 30-second in-process circuit after three consecutive failures for one provider. Health observations are persisted in `chain_provider_health`.

## RPC capabilities

Implemented for EVM:

- `eth_chainId`
- `eth_blockNumber`
- `eth_getBalance`
- `eth_getTransactionByHash`
- `eth_getTransactionReceipt`
- `eth_getBlockByNumber`
- `eth_getLogs`
- `eth_call`

The tracker validates the chain ID before accepting a receipt. Real fallback verification:

- Base Sepolia chain ID `84532`, latest block `70,962,941`, receipt block `70,897,838`, success, 3 logs.
- Ethereum Sepolia chain ID `11155111`, receipt block `12,322,542`, success, 11 logs.

## Health

`/admin/circle/providers` shows Chainstack configuration/health, fallback health, latency, latest block, block lag, consecutive failures and last error. `POST /api/admin/circle/providers/check` runs probes; `/api/cron/chain-tracker` runs them with tracking.

Current actual health:

- Chainstack: unconfigured for all five EVM networks.
- JSON-RPC fallback: healthy for Ethereum, Base, Arbitrum, Optimism and Polygon Amoy.
- Polygon Amoy fallback was recovered by replacing the intermittent public endpoint with the verified PublicNode Amoy endpoint; `eth_chainId` returned `80002` and the latest block was observed.
- Health rows: 10 (2 providers × 5 networks).

## Not implemented / blocked

- Chainstack WebSocket subscriptions and backfill: no Chainstack endpoint/plan.
- Two-provider disagreement detection: only one configured provider (fallback) in this environment.
- Solana Chainstack/Yellowstone: not configured; no live Solana transaction.
- Mainnet: no production credentials or endpoints.
