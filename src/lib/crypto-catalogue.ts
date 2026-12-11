/**
 * Noah sandbox crypto catalogue (documented and reconciled 2026-12-06).
 * 14 assets / 25 asset-network combinations. Balances are customer ledger
 * liabilities, never Noah business treasury balances.
 */
export type CryptoAsset = {
  code: string;
  name: string;
  kind: "stable" | "crypto";
  decimals: number;
  sandboxCode: string;
  networks: string[];
};

export const CRYPTO_ASSETS: CryptoAsset[] = [
  { code: "BTC", name: "Bitcoin", kind: "crypto", decimals: 8, sandboxCode: "BTC_TEST", networks: ["Bitcoin"] },
  { code: "CELO", name: "Celo", kind: "crypto", decimals: 18, sandboxCode: "CELO_TEST", networks: ["Celo"] },
  { code: "ETH", name: "Ether", kind: "crypto", decimals: 18, sandboxCode: "ETH_TEST_SEPOLIA", networks: ["Ethereum"] },
  { code: "EURC", name: "Euro Coin", kind: "stable", decimals: 6, sandboxCode: "EURC_TEST", networks: ["Base", "Solana"] },
  { code: "FLOW", name: "Flow", kind: "crypto", decimals: 18, sandboxCode: "FLOW_TEST", networks: ["FlowEvm"] },
  { code: "MATIC", name: "Polygon", kind: "crypto", decimals: 18, sandboxCode: "MATIC_TEST", networks: ["PolygonPos"] },
  { code: "PYUSD", name: "PayPal USD", kind: "stable", decimals: 6, sandboxCode: "PYUSD_TEST", networks: ["FlowEvm", "Solana"] },
  { code: "SOL", name: "Solana", kind: "crypto", decimals: 9, sandboxCode: "SOL_TEST", networks: ["Solana"] },
  { code: "TRX", name: "TRON", kind: "crypto", decimals: 6, sandboxCode: "TRX_TEST", networks: ["Tron"] },
  { code: "USDC", name: "USD Coin", kind: "stable", decimals: 6, sandboxCode: "USDC_TEST", networks: ["Base", "Celo", "Ethereum", "Gnosis", "PolygonPos", "Solana", "Tron"] },
  { code: "USDG", name: "Global Dollar", kind: "stable", decimals: 6, sandboxCode: "USDG_TEST", networks: ["Solana"] },
  { code: "USDPT", name: "Pax Dollar", kind: "stable", decimals: 6, sandboxCode: "USDPT_TEST", networks: ["Solana"] },
  { code: "USDT", name: "Tether USD", kind: "stable", decimals: 6, sandboxCode: "USDT_TEST", networks: ["Celo", "Ethereum", "PolygonPos", "Tron"] },
  { code: "XDAI", name: "xDAI", kind: "stable", decimals: 18, sandboxCode: "XDAI_TEST", networks: ["Gnosis"] },
];

export const CRYPTO_ASSET_BY_CODE = Object.fromEntries(CRYPTO_ASSETS.map((a) => [a.code, a]));
export const CRYPTO_NETWORK_COUNT = CRYPTO_ASSETS.reduce((n, a) => n + a.networks.length, 0);
