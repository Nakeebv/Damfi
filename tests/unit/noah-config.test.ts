import { describe, expect, it } from "vitest";
import { publicNoahConfig, readNoahConfig, resetNoahConfigForTests } from "@/lib/noah/config";

const key = `apikey_sandbox_${"a".repeat(40)}`;

describe("Noah configuration", () => {
  it("accepts a sandbox key only with a sandbox environment", () => {
    const config = readNoahConfig({ NOAH_ENV: "sandbox", NOAH_API_KEY: key });
    expect(config.configured).toBe(true);
    expect(config.environment).toBe("sandbox");
    expect(config.baseUrl).toBe("https://api.sandbox.noah.com/v1");
  });

  it("refuses a sandbox key in production", () => {
    expect(() => readNoahConfig({ NOAH_ENV: "production", NOAH_API_KEY: key })).toThrow(/does not belong/);
  });

  it("allows fiat to be disabled without breaking startup", () => {
    const config = readNoahConfig({});
    expect(config.configured).toBe(false);
    expect(config.environment).toBe("sandbox");
  });

  it("refuses the repository placeholder settlement address", () => {
    const config = readNoahConfig({
      NOAH_ENV: "sandbox",
      NOAH_API_KEY: key,
      NOAH_SETTLEMENT_ADDRESS: "0x000000000000000000000000000000000000dead",
    });
    expect(config.settlementAddress).toBeTruthy();
    expect(config.settlementAddressUsable).toBe(false);
  });

  it("never exposes the API key in the public projection", () => {
    const previous = process.env.NOAH_API_KEY;
    const previousEnv = process.env.NOAH_ENV;
    process.env.NOAH_API_KEY = key;
    process.env.NOAH_ENV = "sandbox";
    resetNoahConfigForTests();
    try {
      const pub = publicNoahConfig();
      expect(JSON.stringify(pub)).not.toContain("a".repeat(20));
      expect(pub.apiKeyConfigured).toBe(true);
    } finally {
      if (previous === undefined) delete process.env.NOAH_API_KEY;
      else process.env.NOAH_API_KEY = previous;
      if (previousEnv === undefined) delete process.env.NOAH_ENV;
      else process.env.NOAH_ENV = previousEnv;
      resetNoahConfigForTests();
    }
  });
});
