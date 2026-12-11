import { describe, expect, it } from "vitest";
import {
  applyPercent,
  DecimalError,
  formatDecimal,
  formatUnits,
  fromDb,
  parseDecimal,
  toDbFixed8,
} from "@/lib/decimal";

describe("decimal arithmetic", () => {
  it("parses and formats exact decimal strings", () => {
    expect(formatDecimal(parseDecimal("1.23"))).toBe("1.23");
    expect(formatDecimal(parseDecimal("0.000001"))).toBe("0.000001");
    expect(formatDecimal(parseDecimal("-12.5"))).toBe("-12.5");
    expect(formatDecimal(parseDecimal("0"))).toBe("0");
  });

  it("adds without binary floating point error", () => {
    const total = parseDecimal("0.1") + parseDecimal("0.2");
    expect(formatDecimal(total)).toBe("0.3");
    expect(toDbFixed8(total)).toBe("0.30000000");
  });

  it("keeps all six USDC decimals and refuses finer values at the ledger boundary", () => {
    expect(toDbFixed8(parseDecimal("1.123456"))).toBe("1.12345600");
    expect(() => toDbFixed8(parseDecimal("1.123456789"))).toThrow(DecimalError);
  });

  it("formats units at the asset precision and refuses truncation", () => {
    expect(formatUnits(parseDecimal("1.5"), 6)).toBe("1.5");
    expect(formatUnits(parseDecimal("1.500000"), 6)).toBe("1.5");
    expect(() => formatUnits(parseDecimal("1.0000001"), 6)).toThrow(DecimalError);
  });

  it("applies percentages with round-up and no float", () => {
    expect(formatDecimal(applyPercent(parseDecimal("10"), "3"))).toBe("0.3");
    expect(formatDecimal(applyPercent(parseDecimal("1"), "3"))).toBe("0.03");
    expect(formatDecimal(applyPercent(parseDecimal("0.01"), "3"))).toBe("0.0003");
  });

  it("rejects malformed and exponent inputs", () => {
    expect(() => parseDecimal("1e-7")).toThrow(DecimalError);
    expect(() => parseDecimal("1,000")).toThrow(DecimalError);
    expect(() => parseDecimal("1.1234567890123456789")).toThrow(DecimalError);
    expect(() => parseDecimal(Number.POSITIVE_INFINITY)).toThrow(DecimalError);
  });

  it("reads PostgreSQL numeric strings exactly", () => {
    expect(formatDecimal(fromDb("0.10000000"))).toBe("0.1");
    expect(formatDecimal(fromDb("12.34567890"))).toBe("12.3456789");
    expect(fromDb(null)).toBe(0n);
  });
});
