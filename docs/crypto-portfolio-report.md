# Crypto Portfolio Report

**Date:** 2026-12-06 · **Environment:** Noah sandbox · **Verdict:** PARTIAL (catalogue/UI complete; funded balances blocked)

## Catalogue

Documented sandbox catalogue reconciled against the official Supported Digital Currencies and Testnet Currencies pages:

| Asset | Sandbox code | Networks | Decimals |
| --- | --- | --- | --- |
| BTC | BTC_TEST | Bitcoin | 8 |
| CELO | CELO_TEST | Celo | 18 |
| ETH | ETH_TEST_SEPOLIA | Ethereum | 18 |
| EURC | EURC_TEST | Base, Solana | 6 |
| FLOW | FLOW_TEST | FlowEvm | 18 |
| MATIC | MATIC_TEST | PolygonPos | 18 |
| PYUSD | PYUSD_TEST | FlowEvm, Solana | 6 |
| SOL | SOL_TEST | Solana | 9 |
| TRX | TRX_TEST | Tron | 6 |
| USDC | USDC_TEST | Base, Celo, Ethereum, Gnosis, PolygonPos, Solana, Tron | 6 |
| USDG | USDG_TEST | Solana | 6 |
| USDPT | USDPT_TEST | Solana | 6 |
| USDT | USDT_TEST | Celo, Ethereum, PolygonPos, Tron | 6 |
| XDAI | XDAI_TEST | Gnosis | 18 |

**Total:** 14 assets, 25 asset-network routes. The customer wallet now renders every asset, including zero balances, with its supported networks.

## Balance source

- Customer crypto balances are read from the DamFi balances table (ledger projection), keyed by asset, and returned as cryptoBalances.
- Current balances are all zero; none is invented.
- Noah GET /balances is the **business treasury** balance and is displayed only in admin provider health. It is not added to customer liabilities.
- USDC is one balance with multiple networks; the UI does not create seven separate USDC balances.

## Gap: ledger precision

- Existing ledger columns use numeric(30,8). This is adequate for 6/8-decimal assets but not exact for 18-decimal assets (ETH, CELO, FLOW, MATIC, XDAI).
- No funded 18-decimal balance exists today, so no amount was rounded or fabricated.
- Before accepting an 18-decimal deposit, migrate ledger columns/formatting to the asset's exact precision (numeric(38,18) or text with asset decimals) and stop using floating point. This is a documented blocker, not silently ignored.

## Receive / withdrawal

- No crypto deposit address is shown: address generation is part of the Standard automated-payout workflow, which requires a FormSessionID and funded USDC_TEST. No address was fabricated.
- Crypto withdrawal route exists and validates TravelRule/GrossAmount, but no crypto balance exists and its reservation lifecycle is not implemented.
- Actions shown in the portfolio link to Receive/Withdraw; they do not claim a funded or executable route.


## 2026-12-06 pre-funding update

- Precision tests added: 6-decimal amounts are exact; 18-decimal amounts round to zero at numeric(30,8).
- ETH, CELO, FLOW, MATIC and XDAI remain BLOCKED for funded balances until a safe precision migration.
- Crypto withdrawal now uses reserve/settle/release and deterministic idempotency; no funded withdrawal was tested.
- Standard workflow tables and admin monitor added; they are empty because no FormSessionID/quote exists.

## Customer UI evidence

- /app/wallet renders 14 assets and 25 network routes; all balances show zero.
- /app/swap separates bank onramp, automated payout, direct sell and internal exchange.
- Screenshots: docs/screenshots-crypto/wallet-crypto.png and conversion-flows.png.
