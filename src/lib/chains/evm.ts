import type { ChainNetwork } from "./config";

export class ChainProviderError extends Error {
  retryable: boolean;
  constructor(message: string, retryable = true) {
    super(message);
    this.name = "ChainProviderError";
    this.retryable = retryable;
  }
}

export type EvmLog = {
  address: string;
  topics: string[];
  data: string;
  logIndex: number;
  blockNumber: number;
  transactionHash: string;
};

export type EvmTransaction = {
  hash: string;
  blockNumber: number | null;
  blockHash: string | null;
  from: string;
  to: string | null;
  value: string;
  gasUsed: string | null;
  effectiveGasPrice: string | null;
};

export type EvmReceipt = {
  transactionHash: string;
  blockNumber: number;
  blockHash: string;
  status: "success" | "failed" | "unknown";
  gasUsed: string | null;
  effectiveGasPrice: string | null;
  logs: EvmLog[];
};

export type EvmTokenTransfer = {
  hash: string;
  blockNumber: number;
  logIndex: number;
  tokenAddress: string;
  from: string;
  to: string;
  amountRaw: string;
};

export type EvmProvider = {
  name: "etherscan-v2" | "json-rpc";
  transaction(hash: string): Promise<EvmTransaction | null>;
  receipt(hash: string): Promise<EvmReceipt | null>;
  blockNumber(): Promise<number>;
  tokenTransfers(input: { address: string; tokenAddress: string; fromBlock: number; toBlock: number }): Promise<EvmTokenTransfer[]>;
};

const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const hex = (n: number | bigint) => `0x${n.toString(16)}`;
const num = (value: unknown): number | null => {
  if (typeof value === "number") return value;
  if (typeof value === "string" && /^0x[0-9a-f]+$/i.test(value)) return Number.parseInt(value, 16);
  if (typeof value === "string" && /^\d+$/.test(value)) return Number(value);
  return null;
};
const topicAddress = (topic: string) => `0x${topic.slice(-40)}`.toLowerCase();
const wordToBigInt = (data: string, index = 0) => {
  const word = data.slice(2 + index * 64, 2 + (index + 1) * 64);
  return word ? BigInt(`0x${word}`).toString() : "0";
};

function decodeTransferLog(log: EvmLog): EvmTokenTransfer | null {
  if (log.topics.length < 3 || log.topics[0].toLowerCase() !== TRANSFER_TOPIC) return null;
  const amountRaw = wordToBigInt(log.data, 0);
  if (!amountRaw || amountRaw === "0") return null;
  return {
    hash: log.transactionHash,
    blockNumber: log.blockNumber,
    logIndex: log.logIndex,
    tokenAddress: log.address.toLowerCase(),
    from: topicAddress(log.topics[1]),
    to: topicAddress(log.topics[2]),
    amountRaw,
  };
}

function normalizeReceipt(result: Record<string, unknown>): EvmReceipt | null {
  const blockNumber = num(result.blockNumber);
  const hash = typeof result.transactionHash === "string" ? result.transactionHash : null;
  const blockHash = typeof result.blockHash === "string" ? result.blockHash : null;
  if (!hash || blockNumber === null || !blockHash) return null;
  const statusHex = typeof result.status === "string" ? result.status : null;
  const logs = Array.isArray(result.logs)
    ? (result.logs as Record<string, unknown>[]).map((log, index) => ({
        address: String(log.address ?? ""),
        topics: Array.isArray(log.topics) ? log.topics.map(String) : [],
        data: String(log.data ?? "0x"),
        logIndex: num(log.logIndex) ?? index,
        blockNumber: num(log.blockNumber) ?? blockNumber,
        transactionHash: String(log.transactionHash ?? hash),
      }))
    : [];
  return {
    transactionHash: hash,
    blockNumber,
    blockHash,
    status: statusHex === "0x1" ? "success" : statusHex === "0x0" ? "failed" : "unknown",
    gasUsed: typeof result.gasUsed === "string" ? result.gasUsed : null,
    effectiveGasPrice: typeof result.effectiveGasPrice === "string" ? result.effectiveGasPrice : null,
    logs,
  };
}

export class JsonRpcEvmProvider implements EvmProvider {
  name = "json-rpc" as const;
  private id = 0;
  constructor(
    private readonly network: ChainNetwork,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  private async call<T>(method: string, params: unknown[]): Promise<T> {
    const response = await this.fetchImpl(this.network.rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++this.id, method, params }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new ChainProviderError(`RPC HTTP ${response.status}`, response.status === 429 || response.status >= 500);
    const payload = (await response.json()) as { result?: T; error?: { message?: string } };
    if (payload.error) throw new ChainProviderError(payload.error.message ?? "RPC error", true);
    return payload.result as T;
  }

  async transaction(hash: string): Promise<EvmTransaction | null> {
    const result = await this.call<Record<string, unknown> | null>("eth_getTransactionByHash", [hash]);
    if (!result) return null;
    return {
      hash,
      blockNumber: num(result.blockNumber),
      blockHash: typeof result.blockHash === "string" ? result.blockHash : null,
      from: String(result.from ?? ""),
      to: typeof result.to === "string" ? result.to : null,
      value: String(result.value ?? "0x0"),
      gasUsed: null,
      effectiveGasPrice: null,
    };
  }

  async receipt(hash: string): Promise<EvmReceipt | null> {
    const result = await this.call<Record<string, unknown> | null>("eth_getTransactionReceipt", [hash]);
    return result ? normalizeReceipt(result) : null;
  }

  async blockNumber(): Promise<number> {
    const result = await this.call<string>("eth_blockNumber", []);
    const value = num(result);
    if (value === null) throw new ChainProviderError("RPC returned an invalid block number");
    return value;
  }

  async tokenTransfers(input: { address: string; tokenAddress: string; fromBlock: number; toBlock: number }): Promise<EvmTokenTransfer[]> {
    const padded = `0x${input.address.toLowerCase().replace(/^0x/, "").padStart(64, "0")}`;
    const logs = await this.call<Record<string, unknown>[]>("eth_getLogs", [{
      address: input.tokenAddress,
      fromBlock: hex(input.fromBlock),
      toBlock: hex(input.toBlock),
      topics: [TRANSFER_TOPIC, null, padded],
    }]);
    return (logs ?? [])
      .map((log, index) => decodeTransferLog({
        address: String(log.address ?? ""),
        topics: Array.isArray(log.topics) ? log.topics.map(String) : [],
        data: String(log.data ?? "0x"),
        logIndex: num(log.logIndex) ?? index,
        blockNumber: num(log.blockNumber) ?? 0,
        transactionHash: String(log.transactionHash ?? ""),
      }))
      .filter((row): row is EvmTokenTransfer => Boolean(row));
  }
}

type EtherscanResponse = { status?: string; message?: string; result?: unknown };

export class EtherscanV2Provider implements EvmProvider {
  name = "etherscan-v2" as const;
  constructor(
    private readonly network: ChainNetwork,
    private readonly apiKey: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  private async get<T>(params: Record<string, string>): Promise<T> {
    const url = new URL("https://api.etherscan.io/v2/api");
    for (const [key, value] of Object.entries({ chainid: String(this.network.etherscanChainId), apikey: this.apiKey, ...params })) url.searchParams.set(key, value);
    const response = await this.fetchImpl(url, { signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new ChainProviderError(`Etherscan HTTP ${response.status}`, response.status === 429 || response.status >= 500);
    const payload = (await response.json()) as EtherscanResponse;
    if (payload.status === "0" && payload.message !== "No transactions found" && !String(payload.message).toLowerCase().includes("no records")) {
      throw new ChainProviderError(payload.message || "Etherscan error", payload.message !== "NOTOK");
    }
    return payload.result as T;
  }

  async transaction(hash: string): Promise<EvmTransaction | null> {
    const result = await this.get<Record<string, unknown> | null>({ module: "proxy", action: "eth_getTransactionByHash", txhash: hash });
    if (!result) return null;
    return {
      hash,
      blockNumber: num(result.blockNumber),
      blockHash: typeof result.blockHash === "string" ? result.blockHash : null,
      from: String(result.from ?? ""),
      to: typeof result.to === "string" ? result.to : null,
      value: String(result.value ?? "0x0"),
      gasUsed: null,
      effectiveGasPrice: null,
    };
  }

  async receipt(hash: string): Promise<EvmReceipt | null> {
    const result = await this.get<Record<string, unknown> | null>({ module: "proxy", action: "eth_getTransactionReceipt", txhash: hash });
    return result ? normalizeReceipt(result) : null;
  }

  async blockNumber(): Promise<number> {
    const result = await this.get<string>({ module: "proxy", action: "eth_blockNumber" });
    const value = num(result);
    if (value === null) throw new ChainProviderError("Etherscan returned an invalid block number");
    return value;
  }

  async tokenTransfers(input: { address: string; tokenAddress: string; fromBlock: number; toBlock: number }): Promise<EvmTokenTransfer[]> {
    const result = await this.get<Record<string, unknown>[]>({
      module: "account",
      action: "tokentx",
      contractaddress: input.tokenAddress,
      address: input.address,
      startblock: String(input.fromBlock),
      endblock: String(input.toBlock),
      sort: "asc",
      page: "1",
      offset: "100",
    });
    if (!Array.isArray(result)) return [];
    return result
      .filter((row) => String(row.contractAddress ?? "").toLowerCase() === input.tokenAddress.toLowerCase())
      .map((row) => ({
        hash: String(row.hash ?? ""),
        blockNumber: Number(row.blockNumber ?? 0),
        logIndex: Number(row.logIndex ?? 0),
        tokenAddress: String(row.contractAddress ?? "").toLowerCase(),
        from: String(row.from ?? "").toLowerCase(),
        to: String(row.to ?? "").toLowerCase(),
        amountRaw: String(row.value ?? "0"),
      }))
      .filter((row) => row.hash && row.to === input.address.toLowerCase());
  }
}

export function evmProvider(network: ChainNetwork): EvmProvider {
  const key = process.env.ETHERSCAN_API_KEY?.trim();
  return key ? new EtherscanV2Provider(network, key) : new JsonRpcEvmProvider(network);
}

export { decodeTransferLog };
