import fs from "node:fs";
import { describe, expect, it } from "vitest";

const templates = [".env.example", ".env.local.example"];

describe("environment templates", () => {
  it("keeps Circle credential slots empty", () => {
    for (const file of templates) {
      const text = fs.readFileSync(file, "utf8");
      expect(text, `${file} CIRCLE_API_KEY`).toMatch(/^CIRCLE_API_KEY=\s*$/m);
      expect(text, `${file} CIRCLE_ENTITY_SECRET`).toMatch(/^CIRCLE_ENTITY_SECRET=\s*$/m);
      expect(text, `${file} CIRCLE_MINT_API_KEY`).toMatch(/^CIRCLE_MINT_API_KEY=\s*$/m);
    }
  });

  it("contains no key-shaped or entity-secret-shaped value", () => {
    for (const file of templates) {
      const text = fs.readFileSync(file, "utf8");
      expect(text, `${file} key-shaped Value`).not.toMatch(/TEST_API_KEY:[0-9a-f]{20,}:/i);
      expect(text, `${file} live-key-shaped value`).not.toMatch(/LIVE_API_KEY:[0-9a-f]{20,}:/i);
      expect(text, `${file} entity-shaped value`).not.toMatch(/CIRCLE_ENTITY_SECRET=[0-9a-f]{64}/i);
      expect(text, `${file} kit key`).not.toMatch(/KIT_KEY:[0-9a-f]/i);
    }
  });

  it("documents the activation and probe gates", () => {
    const text = fs.readFileSync(".env.example", "utf8");
    for (const name of [
      "CIRCLE_ENV",
      "CIRCLE_API_KEY",
      "CIRCLE_ENTITY_SECRET",
      "CIRCLE_WALLET_SET_ID",
      "CIRCLE_WALLETS_ENABLED",
      "CIRCLE_WALLETS_ACCOUNT_APPROVED",
      "CIRCLE_GAS_STATION_ENABLED",
      "CIRCLE_MINT_API_KEY",
      "CIRCLE_MINT_ACCOUNT_APPROVED",
      "CIRCLE_ACTIVATION_ENABLED",
      "CIRCLE_EXTERNAL_PROBES_ENABLED",
      "CIRCLE_READONLY_VERIFICATION_PASSED",
      "CIRCLE_EMERGENCY_DISABLED",
      "CIRCLE_WEBHOOK_ENDPOINT",
      "CRON_SECRET",
    ]) {
      expect(text, name).toContain(name);
    }
  });

  it("does not reference a public client key in server configuration", () => {
    const config = fs.readFileSync("src/lib/circle/config.ts", "utf8");
    expect(config).not.toContain("NEXT_PUBLIC_CIRCLE_CLIENT_KEY");
    expect(config).not.toContain("KIT_KEY");
  });
});
