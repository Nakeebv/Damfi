import type { CircleEnvironment } from "./config";
import { isLedgerPrecisionCompatible, LEDGER_DECIMAL_SCALE } from "@/lib/decimal";

/**
 * The exact Circle Wallets token IDs and chain codes DamFi uses.
 *
 * Source: https://developers.circle.com/wallets/tokens
 *         https://developers.circle.com/wallets/supported-blockchains
 *
 * Token IDs are stable UUIDs. They are cached here deliberately instead of
 * calling the API for every quote. Testnet and mainnet IDs are different and
 * are never mixed: the active environment selects one table.
 */

export type CircleAssetCode = "USDC" | "EURC";

export type CircleNetwork = {
  /** DamFi-facing network id, preserved from the existing UI. */
  id: string;
  label: string;
  /** Circle blockchain code per environment. */
  blockchain: Record<CircleEnvironment, string>;
  tokenId: Record<CircleEnvironment, string>;
  addressKind: "evm" | "sol";
  tokenAddress: Record<CircleEnvironment, string>;
};

const NETWORKS: CircleNetwork[] = [
  {
    id: "Base",
    label: "Base",
    blockchain: { sandbox: "BASE-SEPOLIA", production: "BASE" },
    tokenId: {
      sandbox: "bdf128b4-827b-5267-8f9e-243694989b5f",
      production: "aa7bb533-aeb8-535c-bd65-354aed91ea3d",
    },
    addressKind: "evm",
    tokenAddress: {
      sandbox: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
      production: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    },
  },
  {
    id: "Ethereum",
    label: "Ethereum",
    blockchain: { sandbox: "ETH-SEPOLIA", production: "ETH" },
    tokenId: {
      sandbox: "5797fbd6-3795-519d-84ca-ec4c5f80c3b1",
      production: "b037d751-fb22-5f0d-bae6-47373e7ae3e3",
    },
    addressKind: "evm",
    tokenAddress: {
      sandbox: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
      production: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
    },
  },
  {
    id: "PolygonPos",
    label: "Polygon",
    blockchain: { sandbox: "MATIC-AMOY", production: "MATIC" },
    tokenId: {
      sandbox: "36b6931a-873a-56a8-8a27-b706b17104ee",
      production: "db6905b9-8bcd-5537-8b08-f5548bdf7925",
    },
    addressKind: "evm",
    tokenAddress: {
      sandbox: "0x41E94Eb019C0762f9Bfcf9Fb1E58725BfB0e7582",
      production: "0x3c499c542cef5e3811e1192cE70d8cc03d5c3359",
    },
  },
  {
    id: "Solana",
    label: "Solana",
    blockchain: { sandbox: "SOL-DEVNET", production: "SOL" },
    tokenId: {
      sandbox: "8fb3cadb-0ef4-573d-8fcd-e194f961c728",
      production: "33ca4ef6-2500-5d79-82bf-e3036139cc29",
    },
    addressKind: "sol",
    tokenAddress: {
      sandbox: "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU",
      production: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    },
  },
  {
    id: "Arbitrum",
    label: "Arbitrum",
    blockchain: { sandbox: "ARB-SEPOLIA", production: "ARB" },
    tokenId: {
      sandbox: "4b8daacc-5f47-5909-a3ba-30d171ebad98",
      production: "c87ffcb4-e2cf-5e67-84c6-388c965d2a66",
    },
    addressKind: "evm",
    tokenAddress: {
      sandbox: "0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d",
      production: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831",
    },
  },
  {
    id: "Optimism",
    label: "Optimism",
    blockchain: { sandbox: "OP-SEPOLIA", production: "OP" },
    tokenId: {
      sandbox: "20749a68-e55b-57d3-8359-195543efc2d4",
      production: "63ca9c9c-2f6d-594f-9070-ff2a4042be3a",
    },
    addressKind: "evm",
    tokenAddress: {
      sandbox: "0x5fd84259d66Cd46123540766Be93DFE6D43130D7",
      production: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85",
    },
  },
];

export type CircleAssetMeta = {
  code: CircleAssetCode;
  name: string;
  decimals: number;
  networks: string[];
  /** True only when the token can be represented exactly by numeric(30,8). */
  ledgerCompatible: boolean;
  /** False means documented by Circle but not enabled for DamFi custody. */
  enabled: boolean;
  ledgerScale: number;
};

/** EURC token ids from Circle's token table. Addresses are intentionally not configured while disabled. */
const EURC_TOKEN_IDS: Record<string, Record<CircleEnvironment, string>> = {
  Ethereum: {
    sandbox: "c22b378a-843a-59b6-aaf5-bcba622729e6",
    production: "df63715d-ad2e-50ae-a183-f677905aafc6",
  },
  Base: {
    sandbox: "5b1ba740-7bb7-5695-bd2b-09243ce0f079",
    production: "9e1530d7-6961-5b5d-8434-f9ad12055294",
  },
  Solana: {
    sandbox: "6d0dbfb0-faee-5f0d-b60b-0fd5cd8430e5",
    production: "c20b5a23-408c-518d-8add-0d0857c8666e",
  },
};

export const CIRCLE_ASSETS: Record<CircleAssetCode, CircleAssetMeta> = {
  USDC: {
    code: "USDC",
    name: "USD Coin",
    decimals: 6,
    networks: NETWORKS.map((network) => network.id),
    ledgerCompatible: isLedgerPrecisionCompatible(6),
    enabled: true,
    ledgerScale: LEDGER_DECIMAL_SCALE,
  },
  // Documented by Circle and precision-compatible, but not enabled for DamFi
  // custody until the product, contracts and operations are separately verified.
  EURC: {
    code: "EURC",
    name: "Euro Coin",
    decimals: 6,
    networks: Object.keys(EURC_TOKEN_IDS),
    ledgerCompatible: isLedgerPrecisionCompatible(6),
    enabled: false,
    ledgerScale: LEDGER_DECIMAL_SCALE,
  },
};

/** Assets that are both Circle-supported and exactly representable in the ledger. */
export const LEDGER_COMPATIBLE_CIRCLE_ASSETS = Object.values(CIRCLE_ASSETS).filter((asset) => asset.ledgerCompatible);

export function circleAssetPrecision(asset: string): {
  supported: boolean;
  enabled: boolean;
  decimals: number | null;
  ledgerScale: number;
  compatible: boolean;
  reason: string | null;
} {
  if (!(asset in CIRCLE_ASSETS)) {
    return { supported: false, enabled: false, decimals: null, ledgerScale: LEDGER_DECIMAL_SCALE, compatible: false, reason: "Asset is not configured for Circle" };
  }
  const meta = CIRCLE_ASSETS[asset as CircleAssetCode];
  return {
    supported: true,
    enabled: meta.enabled,
    decimals: meta.decimals,
    ledgerScale: LEDGER_DECIMAL_SCALE,
    compatible: meta.ledgerCompatible,
    reason: !meta.ledgerCompatible
      ? `Token precision ${meta.decimals} exceeds the ledger scale ${LEDGER_DECIMAL_SCALE}`
      : !meta.enabled
        ? "Asset is documented by Circle but not enabled for DamFi custody"
        : null,
  };
}

export function isLedgerCompatibleCircleAsset(asset: string): boolean {
  return asset in CIRCLE_ASSETS && CIRCLE_ASSETS[asset as CircleAssetCode].ledgerCompatible;
}

/** Asset is enabled for DamFi custody, not merely documented by Circle. */
export function isEnabledCircleAsset(asset: string): boolean {
  return asset in CIRCLE_ASSETS && CIRCLE_ASSETS[asset as CircleAssetCode].enabled;
}

export function circleNetworkById(id: string): CircleNetwork | null {
  return NETWORKS.find((network) => network.id === id) ?? null;
}

export function circleNetworks(): CircleNetwork[] {
  return NETWORKS;
}

export function circleNetworksForAsset(asset: string): CircleNetwork[] {
  if (!isEnabledCircleAsset(asset) || !isLedgerCompatibleCircleAsset(asset)) return [];
  const meta = CIRCLE_ASSETS[asset as CircleAssetCode];
  return NETWORKS.filter((network) => meta.networks.includes(network.id));
}

export function circleBlockchain(networkId: string, environment: CircleEnvironment): string | null {
  return circleNetworkById(networkId)?.blockchain[environment] ?? null;
}

export function circleTokenId(asset: string, networkId: string, environment: CircleEnvironment): string | null {
  if (!(asset in CIRCLE_ASSETS)) return null;
  if (asset === "EURC") return EURC_TOKEN_IDS[networkId]?.[environment] ?? null;
  return circleNetworkById(networkId)?.tokenId[environment] ?? null;
}

export function circleTokenAddress(networkId: string, environment: CircleEnvironment): string | null {
  return circleNetworkById(networkId)?.tokenAddress[environment] ?? null;
}

export function networkByBlockchain(blockchain: string, environment: CircleEnvironment): CircleNetwork | null {
  return NETWORKS.find((network) => network.blockchain[environment] === blockchain) ?? null;
}

export function networkByTokenId(tokenId: string, environment: CircleEnvironment): CircleNetwork | null {
  return NETWORKS.find((network) => network.tokenId[environment] === tokenId) ?? null;
}

export function isSupportedCircleAsset(asset: string): asset is CircleAssetCode {
  return isEnabledCircleAsset(asset) && isLedgerCompatibleCircleAsset(asset);
}

export function validateCircleAddress(kind: "evm" | "sol", address: string): boolean {
  const value = address.trim();
  if (kind === "evm") return /^0x[a-fA-F0-9]{40}$/.test(value);
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);
}

/** Token amounts are decimal strings with at most the asset's precision. */
export function isDecimalAmountForAsset(amount: string, asset: CircleAssetCode): boolean {
  const meta = CIRCLE_ASSETS[asset];
  if (!meta.ledgerCompatible) return false;
  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(amount)) return false;
  const fraction = amount.split(".")[1] ?? "";
  if (fraction.length > meta.decimals) return false;
  return Number(amount) > 0;
}

export function circleExplorerUrl(networkId: string, txHash: string): string | null {
  const base: Record<string, string> = {
    Base: "https://basescan.org/tx/",
    Ethereum: "https://etherscan.io/tx/",
    PolygonPos: "https://polygonscan.com/tx/",
    Solana: "https://solscan.io/tx/",
    Arbitrum: "https://arbiscan.io/tx/",
    Optimism: "https://optimistic.etherscan.io/tx/",
  };
  return base[networkId] ? `${base[networkId]}${txHash}` : null;
}
