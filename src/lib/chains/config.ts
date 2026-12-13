import type { CircleEnvironment } from "@/lib/circle/config";
import { circleTokenAddress } from "@/lib/circle/catalog";

export type ChainKind = "evm" | "solana";

export type ChainNetwork = {
  networkId: string;
  label: string;
  blockchain: string;
  kind: ChainKind;
  chainId: number | null;
  displayChainId: string | null;
  usdcAddress: string;
  requiredConfirmations: number;
  explorerBase: string;
  rpcUrl: string;
  /** Server-only Chainstack RPC endpoint; null when not configured. */
  chainstackRpcUrl: string | null;
  /** Etherscan V2 chain id; same as chainId for supported EVM chains. */
  etherscanChainId: number | null;
};

const EVM: Record<string, { chainId: number; rpc: string; confirmations: number }> = {
  Ethereum: { chainId: 1, rpc: "https://ethereum-rpc.publicnode.com", confirmations: 12 },
  Base: { chainId: 8453, rpc: "https://mainnet.base.org", confirmations: 12 },
  PolygonPos: { chainId: 137, rpc: "https://polygon-rpc.com", confirmations: 32 },
  Arbitrum: { chainId: 42161, rpc: "https://arb1.arbitrum.io/rpc", confirmations: 12 },
  Optimism: { chainId: 10, rpc: "https://mainnet.optimism.io", confirmations: 12 },
};

const TEST_EVM: Record<string, { chainId: number; rpc: string; confirmations: number }> = {
  Ethereum: { chainId: 11155111, rpc: "https://ethereum-sepolia-rpc.publicnode.com", confirmations: 12 },
  Base: { chainId: 84532, rpc: "https://sepolia.base.org", confirmations: 12 },
  PolygonPos: { chainId: 80002, rpc: "https://polygon-amoy-bor-rpc.publicnode.com", confirmations: 32 },
  Arbitrum: { chainId: 421614, rpc: "https://sepolia-rollup.arbitrum.io/rpc", confirmations: 12 },
  Optimism: { chainId: 11155420, rpc: "https://sepolia.optimism.io", confirmations: 12 },
};

const EXPLORERS: Record<string, string> = {
  Ethereum: "https://etherscan.io/tx/",
  Base: "https://basescan.org/tx/",
  PolygonPos: "https://polygonscan.com/tx/",
  Arbitrum: "https://arbiscan.io/tx/",
  Optimism: "https://optimistic.etherscan.io/tx/",
  Solana: "https://solscan.io/tx/",
};

const TEST_EXPLORERS: Record<string, string> = {
  Ethereum: "https://sepolia.etherscan.io/tx/",
  Base: "https://sepolia.basescan.org/tx/",
  PolygonPos: "https://amoy.polygonscan.com/tx/",
  Arbitrum: "https://sepolia.arbiscan.io/tx/",
  Optimism: "https://sepolia-optimism.etherscan.io/tx/",
  Solana: "https://solscan.io/tx/",
};

function explorerBase(networkId: string, environment: CircleEnvironment): string {
  return (environment === "sandbox" ? TEST_EXPLORERS : EXPLORERS)[networkId] ?? "";
}

const CHAINSTACK_ENV: Record<string, Record<CircleEnvironment, string>> = {
  Ethereum: { production: "CHAINSTACK_ETHEREUM_MAINNET_RPC_URL", sandbox: "CHAINSTACK_ETHEREUM_SEPOLIA_RPC_URL" },
  Base: { production: "CHAINSTACK_BASE_MAINNET_RPC_URL", sandbox: "CHAINSTACK_BASE_SEPOLIA_RPC_URL" },
  Arbitrum: { production: "CHAINSTACK_ARBITRUM_MAINNET_RPC_URL", sandbox: "CHAINSTACK_ARBITRUM_SEPOLIA_RPC_URL" },
  Optimism: { production: "CHAINSTACK_OPTIMISM_MAINNET_RPC_URL", sandbox: "CHAINSTACK_OPTIMISM_SEPOLIA_RPC_URL" },
  PolygonPos: { production: "CHAINSTACK_POLYGON_MAINNET_RPC_URL", sandbox: "CHAINSTACK_POLYGON_AMOY_RPC_URL" },
};

function chainstackRpc(networkId: string, environment: CircleEnvironment): string | null {
  const key = CHAINSTACK_ENV[networkId]?.[environment];
  const raw = key ? process.env[key]?.trim() : "";
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

const BLOCKCHAINS: Record<CircleEnvironment, Record<string, string>> = {
  sandbox: {
    Ethereum: "ETH-SEPOLIA",
    Base: "BASE-SEPOLIA",
    PolygonPos: "MATIC-AMOY",
    Arbitrum: "ARB-SEPOLIA",
    Optimism: "OP-SEPOLIA",
    Solana: "SOL-DEVNET",
  },
  production: { Ethereum: "ETH", Base: "BASE", PolygonPos: "MATIC", Arbitrum: "ARB", Optimism: "OP", Solana: "SOL" },
};

export function chainNetworkByBlockchain(blockchain: string, environment: CircleEnvironment): ChainNetwork | null {
  const networkId = Object.keys(BLOCKCHAINS[environment]).find((id) => BLOCKCHAINS[environment][id] === blockchain);
  if (!networkId) return null;
  if (networkId === "Solana") {
    return {
      networkId,
      label: "Solana",
      blockchain,
      kind: "solana",
      chainId: null,
      displayChainId: "solana",
      usdcAddress: circleTokenAddress("Solana", environment) ?? "",
      requiredConfirmations: 0,
      explorerBase: TEST_EXPLORERS.Solana,
      rpcUrl: environment === "sandbox" ? "https://api.devnet.solana.com" : "https://api.mainnet-beta.solana.com",
      chainstackRpcUrl: null,
      etherscanChainId: null,
    };
  }
  const cfg = (environment === "sandbox" ? TEST_EVM : EVM)[networkId];
  if (!cfg) return null;
  return {
    networkId,
    label: networkId === "PolygonPos" ? "Polygon" : networkId,
    blockchain,
    kind: "evm",
    chainId: cfg.chainId,
    displayChainId: String(cfg.chainId),
    usdcAddress: circleTokenAddress(networkId, environment) ?? "",
    requiredConfirmations: cfg.confirmations,
    explorerBase: explorerBase(networkId, environment),
    rpcUrl: cfg.rpc,
    chainstackRpcUrl: chainstackRpc(networkId, environment),
    etherscanChainId: cfg.chainId,
  };
}

export function chainNetworkByNetworkId(networkId: string, environment: CircleEnvironment): ChainNetwork | null {
  const blockchain = BLOCKCHAINS[environment][networkId];
  return blockchain ? chainNetworkByBlockchain(blockchain, environment) : null;
}

export function chainExplorerUrl(network: ChainNetwork, txHash: string): string | null {
  if (!txHash || !network.explorerBase) return null;
  if (network.kind === "solana" && network.blockchain === "SOL-DEVNET") {
    return `${network.explorerBase}${txHash}?cluster=devnet`;
  }
  return `${network.explorerBase}${txHash}`;
}
