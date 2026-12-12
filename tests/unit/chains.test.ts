import { describe, expect, it, vi } from "vitest";
import { decodeTransferLog } from "@/lib/chains/evm";
import { calculateConfirmations, evmChainState, solanaChainState } from "@/lib/chains/confirmation";
import { chainExplorerUrl, chainNetworkByBlockchain } from "@/lib/chains/config";
import { JsonRpcEvmProvider } from "@/lib/chains/evm";

const USDC = "0x036CbD53842c5426634e7929541eC2318f3dCF7e";
const TO = "0x87a930c085440baef619736ba69ff1ea8c391fa8";

describe("chain tracking primitives", () => {
  it("parses an ERC-20 Transfer log with exact token identity and amount", () => {
    const log = decodeTransferLog({
      address: USDC,
      topics: [
        "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef",
        `0x${"0".repeat(24)}faec9cdc3ef75713b48f46057b98ba04885e3391`,
        `0x${"0".repeat(24)}${TO.slice(2)}`,
      ],
      data: `0x${(20_000_000n).toString(16).padStart(64, "0")}`,
      logIndex: 7,
      blockNumber: 123,
      transactionHash: "0xabc",
    });
    expect(log).toMatchObject({ tokenAddress: USDC.toLowerCase(), to: TO.toLowerCase(), amountRaw: "20000000", logIndex: 7 });
  });

  it("calculates inclusive confirmations and network finality", () => {
    expect(calculateConfirmations(100, 100)).toBe(1);
    expect(calculateConfirmations(112, 100)).toBe(13);
    expect(evmChainState({ latest: 111, included: 100, required: 12, failed: false })).toEqual({ confirmations: 12, finalized: true, state: "finalized" });
    expect(evmChainState({ latest: 105, included: 100, required: 12, failed: false }).state).toBe("confirming");
    expect(evmChainState({ latest: 120, included: 100, required: 12, failed: true }).state).toBe("failed");
  });

  it("maps Solana commitment without inventing EVM confirmations", () => {
    expect(solanaChainState("finalized", false)).toBe("finalized");
    expect(solanaChainState("confirmed", false)).toBe("confirming");
    expect(solanaChainState("processed", false)).toBe("included");
    expect(solanaChainState("finalized", true)).toBe("failed");
  });

  it("uses configured explorer links only for supported networks", () => {
    const ethereum = chainNetworkByBlockchain("ETH-SEPOLIA", "sandbox");
    expect(ethereum?.chainId).toBe(11155111);
    expect(ethereum?.usdcAddress.toLowerCase()).toBe("0x1c7d4b196cb0c7b01d743fbc6116a902379c7238");
    expect(chainExplorerUrl(ethereum!, "0xabc")).toBe("https://sepolia.etherscan.io/tx/0xabc");
    expect(chainExplorerUrl(chainNetworkByBlockchain("SOL-DEVNET", "sandbox")!, "sig")).toBe("https://solscan.io/tx/sig?cluster=devnet");
  });

  it("reads an EVM receipt and block number through JSON-RPC", async () => {
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { method: string };
      if (body.method === "eth_blockNumber") return Response.json({ jsonrpc: "2.0", id: 1, result: "0x64" });
      if (body.method === "eth_getTransactionReceipt") {
        return Response.json({ jsonrpc: "2.0", id: 1, result: { transactionHash: "0xabc", blockNumber: "0x60", blockHash: "0xblock", status: "0x1", gasUsed: "0x10", effectiveGasPrice: "0x2", logs: [] } });
      }
      return Response.json({ jsonrpc: "2.0", id: 1, result: null });
    });
    const network = chainNetworkByBlockchain("BASE-SEPOLIA", "sandbox")!;
    const provider = new JsonRpcEvmProvider(network, fetchMock as typeof fetch);
    expect(await provider.blockNumber()).toBe(100);
    expect(await provider.receipt("0xabc")).toMatchObject({ blockNumber: 96, blockHash: "0xblock", status: "success" });
  });
});
