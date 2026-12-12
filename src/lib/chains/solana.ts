import type { ChainNetwork } from "./config";
import { ChainProviderError } from "./evm";

export type SolanaObservation = {
  signature: string;
  slot: number;
  commitment: "processed" | "confirmed" | "finalized" | null;
  success: boolean | null;
  error: string | null;
  blockTime: number | null;
  tokenTransfers: { mint: string; from: string; to: string; amountRaw: string }[];
};

export type SolanaProvider = {
  name: "solana-rpc";
  getTransaction(signature: string): Promise<SolanaObservation | null>;
  getStatus(signature: string): Promise<{ commitment: "processed" | "confirmed" | "finalized" | null; slot: number | null } | null>;
  slot(): Promise<number>;
  signForAddress(address: string, limit?: number): Promise<string[]>;
};

export class SolanaRpcProvider implements SolanaProvider {
  name = "solana-rpc" as const;
  private id = 0;
  constructor(private readonly network: ChainNetwork, private readonly fetchImpl: typeof fetch = fetch) {}

  private async call<T>(method: string, params: unknown[]): Promise<T> {
    const response = await this.fetchImpl(this.network.rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++this.id, method, params }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new ChainProviderError(`Solana RPC HTTP ${response.status}`, response.status === 429 || response.status >= 500);
    const payload = (await response.json()) as { result?: T; error?: { message?: string } };
    if (payload.error) throw new ChainProviderError(payload.error.message ?? "Solana RPC error", true);
    return payload.result as T;
  }

  async getStatus(signature: string): Promise<{ commitment: "processed" | "confirmed" | "finalized" | null; slot: number | null } | null> {
    const result = await this.call<{ value?: ({ confirmationStatus?: string; slot?: number; err?: unknown } | null)[] }>(
      "getSignatureStatuses",
      [[signature], { searchTransactionHistory: true }],
    );
    const row = result?.value?.[0];
    if (!row) return null;
    const commitment = row.confirmationStatus === "finalized" ? "finalized" : row.confirmationStatus === "confirmed" ? "confirmed" : row.confirmationStatus === "processed" ? "processed" : null;
    return { commitment, slot: row.slot ?? null };
  }

  async getTransaction(signature: string): Promise<SolanaObservation | null> {
    const result = await this.call<Record<string, unknown> | null>("getTransaction", [
      signature,
      { encoding: "jsonParsed", commitment: "confirmed", maxSupportedTransactionVersion: 0 },
    ]);
    if (!result) return null;
    const meta = (result.meta ?? {}) as Record<string, unknown>;
    const transaction = (result.transaction ?? {}) as Record<string, unknown>;
    const message = (transaction.message ?? {}) as Record<string, unknown>;
    const post = Array.isArray(meta.postTokenBalances) ? meta.postTokenBalances as Record<string, unknown>[] : [];
    const pre = Array.isArray(meta.preTokenBalances) ? meta.preTokenBalances as Record<string, unknown>[] : [];
    const transfers: SolanaObservation["tokenTransfers"] = [];
    const byAccount = new Map<string, { pre: bigint; post: bigint; owner: string; mint: string }>();
    for (const row of [...pre, ...post]) {
      const accountIndex = String(row.accountIndex ?? "");
      const amount = BigInt(String((row.uiTokenAmount as { amount?: string } | undefined)?.amount ?? "0"));
      const current = byAccount.get(accountIndex) ?? { pre: 0n, post: 0n, owner: String(row.owner ?? ""), mint: String(row.mint ?? "") };
      if (pre.includes(row)) current.pre = amount; else current.post = amount;
      byAccount.set(accountIndex, current);
    }
    for (const value of byAccount.values()) {
      if (value.post > value.pre) transfers.push({ mint: value.mint, from: "", to: value.owner, amountRaw: (value.post - value.pre).toString() });
      if (value.pre > value.post) transfers.push({ mint: value.mint, from: value.owner, to: "", amountRaw: (value.pre - value.post).toString() });
    }
    return {
      signature,
      slot: Number(result.slot ?? 0),
      commitment: null,
      success: meta.err == null,
      error: meta.err ? JSON.stringify(meta.err) : null,
      blockTime: typeof result.blockTime === "number" ? result.blockTime : null,
      tokenTransfers: transfers,
    };
  }

  async slot(): Promise<number> {
    return this.call<number>("getSlot", [{ commitment: "finalized" }]);
  }

  async signForAddress(address: string, limit = 25): Promise<string[]> {
    const result = await this.call<{ signature: string }[]>("getSignaturesForAddress", [address, { limit }]);
    return (result ?? []).map((row) => row.signature);
  }
}

export function solanaProvider(network: ChainNetwork): SolanaProvider {
  return new SolanaRpcProvider(network);
}
