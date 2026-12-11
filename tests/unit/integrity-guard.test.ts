import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const script = resolve("scripts/verify-integrity.mjs");

function run(env: Record<string, string | undefined>) {
  return spawnSync(process.execPath, [script], {
    cwd: resolve("."),
    encoding: "utf8",
    env: {
      ...process.env,
      NODE_ENV: "test",
      DATABASE_URL: "postgresql://user:pass@127.0.0.1:5432/damfi",
      DAMFI_INTEGRITY_TEST: undefined,
      ...env,
    },
  });
}

describe("destructive integrity script safety guard", () => {
  it("refuses without the explicit disposable-test flag", () => {
    const result = run({});
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("DAMFI_INTEGRITY_TEST=1 is required");
  });

  it("refuses production", () => {
    const result = run({ DAMFI_INTEGRITY_TEST: "1", NODE_ENV: "production" });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("NODE_ENV=production is not permitted");
  });

  it("refuses a non-loopback database host", () => {
    const result = run({
      DAMFI_INTEGRITY_TEST: "1",
      DATABASE_URL: "postgresql://user:pass@10.0.0.5:5432/damfi",
    });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("loopback");
  });

  it("refuses a production-looking database name", () => {
    const result = run({
      DAMFI_INTEGRITY_TEST: "1",
      DATABASE_URL: "postgresql://user:pass@127.0.0.1:5432/damfi_prod",
    });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("local development database");
  });
});
