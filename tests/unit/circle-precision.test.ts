import { describe, expect, it } from "vitest";
import {
  assertLedgerPrecision,
  isLedgerPrecisionCompatible,
  LEDGER_DECIMAL_SCALE,
} from "@/lib/decimal";
import {
  circleAssetPrecision,
  circleNetworksForAsset,
  isDecimalAmountForAsset,
  isEnabledCircleAsset,
  isLedgerCompatibleCircleAsset,
  isSupportedCircleAsset,
} from "@/lib/circle/catalog";

describe("ledger precision compatibility", () => {
  it("accepts 0–8 decimals and rejects finer precision", () => {
    expect(isLedgerPrecisionCompatible(0)).toBe(true);
    expect(isLedgerPrecisionCompatible(6)).toBe(true);
    expect(isLedgerPrecisionCompatible(8)).toBe(true);
    expect(isLedgerPrecisionCompatible(9)).toBe(false);
    expect(isLedgerPrecisionCompatible(18)).toBe(false);
    expect(isLedgerPrecisionCompatible(-1)).toBe(false);
    expect(isLedgerPrecisionCompatible(1.5)).toBe(false);
  });

  it("throws instead of truncating a finer token", () => {
    expect(() => assertLedgerPrecision(6)).not.toThrow();
    expect(() => assertLedgerPrecision(8)).not.toThrow();
    expect(() => assertLedgerPrecision(9)).toThrow(/supports at most 8/);
    expect(() => assertLedgerPrecision(18, "ExampleToken")).toThrow(/ExampleToken/);
  });

  it("reports USDC as exactly representable at ledger scale 8", () => {
    const precision = circleAssetPrecision("USDC");
    expect(precision).toMatchObject({
      supported: true,
      enabled: true,
      decimals: 6,
      ledgerScale: LEDGER_DECIMAL_SCALE,
      compatible: true,
      reason: null,
    });
    expect(isLedgerCompatibleCircleAsset("USDC")).toBe(true);
    expect(isLedgerCompatibleCircleAsset("EURC")).toBe(true);
    expect(isLedgerCompatibleCircleAsset("UNKNOWN")).toBe(false);
    expect(isEnabledCircleAsset("USDC")).toBe(true);
    expect(isEnabledCircleAsset("EURC")).toBe(false);
    expect(isSupportedCircleAsset("USDC")).toBe(true);
    expect(isSupportedCircleAsset("EURC")).toBe(false);
    expect(circleNetworksForAsset("USDC")).toHaveLength(6);
    expect(circleNetworksForAsset("EURC")).toHaveLength(0);
    expect(circleAssetPrecision("EURC")).toMatchObject({
      supported: true,
      enabled: false,
      decimals: 6,
      compatible: true,
      reason: "Asset is documented by Circle but not enabled for DamFi custody",
    });
  });

  it("uses the same precision rule for customer amount validation", () => {
    expect(isDecimalAmountForAsset("1.123456", "USDC")).toBe(true);
    expect(isDecimalAmountForAsset("1.1234567", "USDC")).toBe(false);
    expect(isDecimalAmountForAsset("1", "USDC")).toBe(true);
  });
});
