import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const script = resolve("scripts/verify-circle-readonly.mjs");

function run(env: Record<string, string | undefined>) {
  return spawnSync(process.execPath, [script], {
    cwd: resolve("."),
    encoding: "utf8",
    env: {
      ...process.env,
      NODE_ENV: "test",
      CIRCLE_ENV: "sandbox",
      CIRCLE_API_KEY: "not-a-test-key",
      CIRCLE_ENTITY_SECRET: "a".repeat(64),
      CIRCLE_WALLET_SET_ID: "34a1c695-4570-55d8-aa14-c0bfb1dbd1fe",
      CIRCLE_READONLY_VERIFY: undefined,
      ...env,
    },
  });
}

describe("read-only Circle verification guard", () => {
  it("refuses without explicit authorization", () => {
    const result = run({});
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("CIRCLE_READONLY_VERIFY=1 is required");
  });

  it("refuses production", () => {
    const result = run({ CIRCLE_READONLY_VERIFY: "1", NODE_ENV: "production" });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("NODE_ENV=production");
  });

  it("refuses non-sandbox", () => {
    const result = run({ CIRCLE_READONLY_VERIFY: "1", CIRCLE_ENV: "production" });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("CIRCLE_ENV must be sandbox");
  });

  it("refuses a non-test key without making a request", () => {
    const result = run({ CIRCLE_READONLY_VERIFY: "1", CIRCLE_API_KEY: "LIVE_API_KEY:id:secret" });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("TEST_API_KEY");
  });
});
