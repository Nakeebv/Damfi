import { describe, expect, it } from "vitest";
import {
  circleBlockchain,
  circleNetworkById,
  circleTokenId,
  isDecimalAmountForAsset,
  networkByBlockchain,
  networkByTokenId,
  validateCircleAddress,
} from "@/lib/circle/catalog";

describe("Circle catalogue", () => {
  it("maps each supported network to distinct testnet and mainnet chain codes", () => {
    expect(circleBlockchain("Base", "sandbox")).toBe("BASE-SEPOLIA");
    expect(circleBlockchain("Base", "production")).toBe("BASE");
    expect(circleBlockchain("Solana", "sandbox")).toBe("SOL-DEVNET");
    expect(circleBlockchain("Solana", "production")).toBe("SOL");
    expect(circleBlockchain("Unknown", "production")).toBeNull();
  });

  it("uses the documented USDC token IDs per environment", () => {
    expect(circleTokenId("USDC", "Base", "production")).toBe("aa7bb533-aeb8-535c-bd65-354aed91ea3d");
    expect(circleTokenId("USDC", "Base", "sandbox")).toBe("bdf128b4-827b-5267-8f9e-243694989b5f");
    expect(circleTokenId("USDC", "Ethereum", "production")).toBe("b037d751-fb22-5f0d-bae6-47373e7ae3e3");
    expect(circleTokenId("USDC", "Solana", "sandbox")).toBe("8fb3cadb-0ef4-573d-8fcd-e194f961c728");
    expect(circleTokenId("USDC", "Base", "sandbox")).not.toBe(circleTokenId("USDC", "Base", "production"));
    expect(circleTokenId("BTC", "Base", "production")).toBeNull();
  });

  it("resolves a chain and token back to the user-facing network", () => {
    expect(networkByBlockchain("BASE", "production")?.id).toBe("Base");
    expect(networkByBlockchain("BASE-SEPOLIA", "sandbox")?.id).toBe("Base");
    expect(networkByTokenId("aa7bb533-aeb8-535c-bd65-354aed91ea3d", "production")?.id).toBe("Base");
    expect(circleNetworkById("Base")?.addressKind).toBe("evm");
    expect(circleNetworkById("Solana")?.addressKind).toBe("sol");
  });

  it("validates addresses per chain family", () => {
    expect(validateCircleAddress("evm", "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913")).toBe(true);
    expect(validateCircleAddress("evm", "0x1234")).toBe(false);
    expect(validateCircleAddress("sol", "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v")).toBe(true);
    expect(validateCircleAddress("sol", "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913")).toBe(false);
  });

  it("accepts only positive USDC amounts with at most six decimals", () => {
    expect(isDecimalAmountForAsset("1", "USDC")).toBe(true);
    expect(isDecimalAmountForAsset("1.123456", "USDC")).toBe(true);
    expect(isDecimalAmountForAsset("1.1234567", "USDC")).toBe(false);
    expect(isDecimalAmountForAsset("0", "USDC")).toBe(false);
    expect(isDecimalAmountForAsset("-1", "USDC")).toBe(false);
    expect(isDecimalAmountForAsset("1e3", "USDC")).toBe(false);
  });
});
