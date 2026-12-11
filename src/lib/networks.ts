// Client-safe on-chain network metadata for withdrawals.
// Fees are NOT declared here: the provider quotes them per withdrawal.
import type { AssetCode } from "./assets";

export type NetworkOption = { id: string; label: string; kind: "evm" | "btc" | "sol" };

export const NETWORKS: Partial<Record<AssetCode, NetworkOption[]>> = {
  USDC: [
    { id: "Base", label: "Base", kind: "evm" },
    { id: "Solana", label: "Solana", kind: "sol" },
    { id: "PolygonPos", label: "Polygon", kind: "evm" },
    { id: "Celo", label: "Celo", kind: "evm" },
    { id: "Ethereum", label: "Ethereum", kind: "evm" },
  ],
  BTC: [{ id: "Bitcoin", label: "Bitcoin", kind: "btc" }],
  ETH: [
    { id: "Base", label: "Base", kind: "evm" },
    { id: "Ethereum", label: "Ethereum", kind: "evm" },
  ],
};

export function validateAddress(kind: NetworkOption["kind"], address: string) {
  const a = address.trim();
  if (kind === "evm") return /^0x[a-fA-F0-9]{40}$/.test(a);
  if (kind === "btc") return /^(bc1|tb1|[13])[a-zA-HJ-NP-Z0-9]{25,62}$/.test(a);
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a);
}
