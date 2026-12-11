# Supported assets and networks

## Enabled for DamFi custody

**USDC only**, on six networks.

| DamFi network | Sandbox chain | Production chain | USDC token id (sandbox / production) |
| --- | --- | --- | --- |
| Base | `BASE-SEPOLIA` | `BASE` | `bdf128b4-827b-5267-8f9e-243694989b5f` / `aa7bb533-aeb8-535c-bd65-354aed91ea3d` |
| Ethereum | `ETH-SEPOLIA` | `ETH` | `5797fbd6-3795-519d-84ca-ec4c5f80c3b1` / `b037d751-fb22-5f0d-bae6-47373e7ae3e3` |
| Polygon PoS | `MATIC-AMOY` | `MATIC` | `36b6931a-873a-56a8-8a27-b706b17104ee` / `db6905b9-8bcd-5537-8b08-f5548bdf7925` |
| Solana | `SOL-DEVNET` | `SOL` | `8fb3cadb-0ef4-573d-8fcd-e194f961c728` / `33ca4ef6-2500-5d79-82bf-e3036139cc29` |
| Arbitrum | `ARB-SEPOLIA` | `ARB` | `4b8daacc-5f47-5909-a3ba-30d171ebad98` / `c87ffcb4-e2cf-5e67-84c6-388c965d2a66` |
| Optimism | `OP-SEPOLIA` | `OP` | `20749a68-e55b-57d3-8359-195543efc2d4` / `63ca9c9c-2f6d-594f-9070-ff2a4042be3a` |

Source: Circle's token-id and supported-blockchain tables (`docs/circle/official-product-research.md`).

## Address rules

- EVM: `0x` followed by 40 hexadecimal characters.
- Solana: base58, 32–44 characters.
- Circle validates the address again before submission. DamFi rejects an obviously malformed address before reserving funds.

## Not enabled

| Asset / network | Why |
| --- | --- |
| EURC | Circle supports it on Ethereum, Base, Avalanche and Solana. DamFi catalogues EURC token ids as **discovered but disabled** (`enabled: false`); no EURC ledger asset, address, deposit or withdrawal is exposed until custody/contracts are separately verified |
| BTC / cirBTC | Circle Wallets does not support the Bitcoin chain; cirBTC is a separate token |
| ETH / POL / SOL native tokens | Not offered as customer balances; they are gas assets |
| Avalanche, Unichain, Arc, Monad, Aptos | Documented by Circle, not enabled in DamFi's catalogue |
| Base/Ethereum testnets beyond the six | Deliberately excluded to keep the surface small |

## Token ids are environment-scoped

The catalogue selects the token id and chain code from the same `CIRCLE_ENV`. A sandbox token id is never sent to mainnet and
vice versa. `tests/unit/circle-catalog.test.ts` asserts the distinction.

## EURC discovery

EURC is precision-compatible (6 decimals) but intentionally not enabled. Token ids are recorded for Ethereum, Base and
Solana in `src/lib/circle/catalog.ts`. No EURC contract address, wallet, address, ledger asset or customer catalogue entry is
exposed. Enabling it requires a separate custody and contract verification decision.

## Decimals

USDC uses 6 decimals. Circle returns amounts as decimal strings in whole token units (for example `"1.5"`), not base units.
DamFi stores the provider string exactly and converts to `numeric(30,8)` only for ledger entries, rejecting anything finer than
8 decimals.
