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

export type EvmBlock = { number: number; hash: string; parentHash: string };

export type EvmProvider = {
  name: "etherscan-v2" | "json-rpc" | "chainstack" | "failover";
  chainId(): Promise<number>;
  transaction(hash: string): Promise<EvmTransaction | null>;
  receipt(hash: string): Promise<EvmReceipt | null>;
  blockNumber(): Promise<number>;
  block(number: number): Promise<EvmBlock | null>;
  balance(address: string, block?: number | "latest"): Promise<string>;
  call(to: string, data: string, block?: number | "latest"): Promise<string>;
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
  name: "json-rpc" | "chainstack";
  private id = 0;
  constructor(
    private readonly network: ChainNetwork,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly url = network.rpcUrl,
    name: "json-rpc" | "chainstack" = "json-rpc",
  ) { this.name = name; }

  private async rpcCall<T>(method: string, params: unknown[]): Promise<T> {
    const response = await this.fetchImpl(this.url, {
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

  async chainId(): Promise<number> {
    const result = await this.rpcCall<string>("eth_chainId", []);
    const value = num(result);
    if (value === null) throw new ChainProviderError("RPC returned an invalid chain id");
    return value;
  }

  async transaction(hash: string): Promise<EvmTransaction | null> {
    const result = await this.rpcCall<Record<string, unknown> | null>("eth_getTransactionByHash", [hash]);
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
    const result = await this.rpcCall<Record<string, unknown> | null>("eth_getTransactionReceipt", [hash]);
    return result ? normalizeReceipt(result) : null;
  }

  async blockNumber(): Promise<number> {
    const result = await this.rpcCall<string>("eth_blockNumber", []);
    const value = num(result);
    if (value === null) throw new ChainProviderError("RPC returned an invalid block number");
    return value;
  }

  async block(number: number): Promise<EvmBlock | null> {
    const result = await this.rpcCall<Record<string, unknown> | null>("eth_getBlockByNumber", [hex(number), false]);
    if (!result) return null;
    const value = num(result.number);
    if (value === null) return null;
    return { number: value, hash: String(result.hash ?? ""), parentHash: String(result.parentHash ?? "") };
  }

  async balance(address: string, block: number | "latest" = "latest"): Promise<string> {
    const tag = block === "latest" ? "latest" : hex(block);
    const result = await this.rpcCall<string>("eth_getBalance", [address, tag]);
    if (typeof result !== "string") throw new ChainProviderError("RPC returned an invalid balance");
    return result;
  }

  async call(to: string, data: string, block: number | "latest" = "latest"): Promise<string> {
    const tag = block === "latest" ? "latest" : hex(block);
    const result = await this.rpcCall<string>("eth_call", [{ to, data }, tag]);
    if (typeof result !== "string") throw new ChainProviderError("RPC returned an invalid call result");
    return result;
  }

  async tokenTransfers(input: { address: string; tokenAddress: string; fromBlock: number; toBlock: number }): Promise<EvmTokenTransfer[]> {
    const padded = `0x${input.address.toLowerCase().replace(/^0x/, "").padStart(64, "0")}`;
    const logs = await this.rpcCall<Record<string, unknown>[]>("eth_getLogs", [{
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

  async chainId(): Promise<number> {
    const result = await this.get<string>({ module: "proxy", action: "eth_chainId" });
    const value = num(result);
    if (value === null) throw new ChainProviderError("Etherscan returned an invalid chain id");
    return value;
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

  async block(number: number): Promise<EvmBlock | null> {
    const result = await this.get<Record<string, unknown> | null>({ module: "proxy", action: "eth_getBlockByNumber", tag: hex(number), boolean: "false" });
    if (!result) return null;
    const value = num(result.number);
    if (value === null) return null;
    return { number: value, hash: String(result.hash ?? ""), parentHash: String(result.parentHash ?? "") };
  }

  async balance(address: string, block: number | "latest" = "latest"): Promise<string> {
    return this.get<string>({ module: "proxy", action: "eth_getBalance", address, tag: block === "latest" ? "latest" : hex(block) });
  }

  async call(to: string, data: string, block: number | "latest" = "latest"): Promise<string> {
    return this.get<string>({ module: "proxy", action: "eth_call", to, data, tag: block === "latest" ? "latest" : hex(block) });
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

export class FailoverEvmProvider implements EvmProvider {
  name: "failover" = "failover";
  lastProvider = "none";
  private failures = new Map<string, number>();
  private openUntil = new Map<string, number>();

  constructor(private readonly providers: EvmProvider[]) {}

  private async attempt<T>(operation: (provider: EvmProvider) => Promise<T>): Promise<T> {
    let lastError: unknown = null;
    for (const provider of this.providers) {
      if ((this.openUntil.get(provider.name) ?? 0) > Date.now()) continue;
      try {
        const value = await operation(provider);
        this.failures.set(provider.name, 0);
        this.openUntil.delete(provider.name);
        this.lastProvider = provider.name;
        return value;
      } catch (error) {
        lastError = error;
        const failures = (this.failures.get(provider.name) ?? 0) + 1;
        this.failures.set(provider.name, failures);
        if (failures >= 3) this.openUntil.set(provider.name, Date.now() + 30_000);
      }
    }
    throw lastError ?? new ChainProviderError("No chain provider is available", true);
  }

  chainId() { return this.attempt((p) => p.chainId()); }
  transaction(hash: string) { return this.attempt((p) => p.transaction(hash)); }
  receipt(hash: string) { return this.attempt((p) => p.receipt(hash)); }
  blockNumber() { return this.attempt((p) => p.blockNumber()); }
  block(number: number) { return this.attempt((p) => p.block(number)); }
  balance(address: string, block?: number | "latest") { return this.attempt((p) => p.balance(address, block)); }
  call(to: string, data: string, block?: number | "latest") { return this.attempt((p) => p.call(to, data, block)); }
  tokenTransfers(input: { address: string; tokenAddress: string; fromBlock: number; toBlock: number }) {
    return this.attempt((p) => p.tokenTransfers(input));
  }
}

export function evmProvider(network: ChainNetwork): EvmProvider {
  const providers: EvmProvider[] = [];
  if (network.chainstackRpcUrl) providers.push(new JsonRpcEvmProvider(network, fetch, network.chainstackRpcUrl, "chainstack"));
  const key = process.env.ETHERSCAN_API_KEY?.trim();
  if (key) providers.push(new EtherscanV2Provider(network, key));
  providers.push(new JsonRpcEvmProvider(network));
  return providers.length === 1 ? providers[0] : new FailoverEvmProvider(providers);
}

export { decodeTransferLog };
