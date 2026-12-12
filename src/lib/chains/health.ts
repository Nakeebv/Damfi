import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { chainProviderHealth } from "@/db/schema";
import { getCircleConfig } from "@/lib/circle/config";
import { chainNetworkByBlockchain, type ChainNetwork } from "./config";

type ProviderName = "chainstack" | "json-rpc";

export type ProviderHealth = {
  provider: ProviderName;
  network: string;
  environment: string;
  configured: boolean;
  healthy: boolean;
  latencyMs: number | null;
  consecutiveFailures: number;
  lastBlock: number | null;
  lastSuccessAt: Date | null;
  lastFailureAt: Date | null;
  lastError: string | null;
  checkedAt: Date;
};

async function rpc(url: string, method: string, params: unknown[]): Promise<unknown> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error(`RPC HTTP ${response.status}`);
  const payload = (await response.json()) as { result?: unknown; error?: { message?: string } };
  if (payload.error) throw new Error(payload.error.message ?? "RPC error");
  return payload.result;
}

const blockNumber = (value: unknown) => typeof value === "string" && /^0x[0-9a-f]+$/i.test(value) ? Number.parseInt(value, 16) : null;
const chainId = (value: unknown) => typeof value === "string" && /^0x[0-9a-f]+$/i.test(value) ? Number.parseInt(value, 16) : null;

async function probe(network: ChainNetwork, url: string, expectedChainId: number) {
  const started = Date.now();
  const id = chainId(await rpc(url, "eth_chainId", []));
  if (id !== expectedChainId) throw new Error(`Chain id mismatch: expected ${expectedChainId}`);
  const block = blockNumber(await rpc(url, "eth_blockNumber", []));
  if (block === null) throw new Error("Invalid block number");
  return { latencyMs: Date.now() - started, block };
}

async function upsert(input: {
  provider: ProviderName;
  network: ChainNetwork;
  environment: string;
  configured: boolean;
  healthy: boolean;
  latencyMs: number | null;
  block: number | null;
  error: string | null;
}) {
  const [existing] = await db.select().from(chainProviderHealth).where(and(
    eq(chainProviderHealth.provider, input.provider),
    eq(chainProviderHealth.environment, input.environment),
    eq(chainProviderHealth.network, input.network.networkId),
  )).limit(1);
  const consecutiveFailures = input.healthy ? 0 : (existing?.consecutiveFailures ?? 0) + 1;
  const now = new Date();
  const values = {
    provider: input.provider,
    environment: input.environment,
    network: input.network.networkId,
    configured: input.configured,
    healthy: input.healthy,
    latencyMs: input.latencyMs,
    consecutiveFailures,
    lastBlock: input.block,
    lastSuccessAt: input.healthy ? now : existing?.lastSuccessAt ?? null,
    lastFailureAt: input.healthy ? existing?.lastFailureAt ?? null : now,
    lastError: input.error,
    checkedAt: now,
  };
  if (existing) await db.update(chainProviderHealth).set(values).where(eq(chainProviderHealth.id, existing.id));
  else await db.insert(chainProviderHealth).values(values);
}

export async function runProviderHealthChecks(): Promise<ProviderHealth[]> {
  const environment = getCircleConfig().environment;
  const networks = ["Ethereum", "Base", "Arbitrum", "Optimism", "PolygonPos"]
    .map((id) => chainNetworkByBlockchain(
      environment === "sandbox"
        ? ({ Ethereum: "ETH-SEPOLIA", Base: "BASE-SEPOLIA", Arbitrum: "ARB-SEPOLIA", Optimism: "OP-SEPOLIA", PolygonPos: "MATIC-AMOY" } as Record<string, string>)[id]
        : ({ Ethereum: "ETH", Base: "BASE", Arbitrum: "ARB", Optimism: "OP", PolygonPos: "MATIC" } as Record<string, string>)[id],
      environment,
    ))
    .filter((network): network is ChainNetwork => Boolean(network));

  for (const network of networks) {
    if (network.chainstackRpcUrl) {
      try {
        const result = await probe(network, network.chainstackRpcUrl, network.chainId!);
        await upsert({ provider: "chainstack", network, environment, configured: true, healthy: true, latencyMs: result.latencyMs, block: result.block, error: null });
      } catch (error) {
        await upsert({ provider: "chainstack", network, environment, configured: true, healthy: false, latencyMs: null, block: null, error: error instanceof Error ? error.message.slice(0, 300) : "probe failed" });
      }
    } else {
      await upsert({ provider: "chainstack", network, environment, configured: false, healthy: false, latencyMs: null, block: null, error: "Endpoint not configured" });
    }

    try {
      const result = await probe(network, network.rpcUrl, network.chainId!);
      await upsert({ provider: "json-rpc", network, environment, configured: true, healthy: true, latencyMs: result.latencyMs, block: result.block, error: null });
    } catch (error) {
      await upsert({ provider: "json-rpc", network, environment, configured: true, healthy: false, latencyMs: null, block: null, error: error instanceof Error ? error.message.slice(0, 300) : "probe failed" });
    }
  }
  return listProviderHealth();
}

export async function listProviderHealth(): Promise<ProviderHealth[]> {
  return db.select().from(chainProviderHealth).orderBy(chainProviderHealth.network, chainProviderHealth.provider) as Promise<ProviderHealth[]>;
}
