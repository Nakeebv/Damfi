/**
 * Environment validation tests for the Circle integration.
 *
 * Each case starts a fresh Node process and imports the real configuration
 * modules. No Circle credential is required and no secret is printed.
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
import dotenv from "dotenv";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
dotenv.config({ path: resolve(root, ".env.local") });
dotenv.config({ path: resolve(root, ".env") });

const base = {
  DATABASE_URL: process.env.DATABASE_URL,
  APP_URL: process.env.APP_URL || "http://localhost:3000",
  NODE_ENV: "test",
  COOKIE_SECURE: "false",
  CIRCLE_ENV: "",
  CIRCLE_API_KEY: "",
  CIRCLE_ENTITY_SECRET: "",
  CIRCLE_WALLET_SET_ID: "",
  CIRCLE_WALLETS_ENABLED: "",
  CIRCLE_WITHDRAWALS_ENABLED: "",
  CIRCLE_MINT_API_KEY: "",
  CIRCLE_MINT_ENABLED: "",
  CIRCLE_MINT_ACCOUNT_APPROVED: "",
  CIRCLE_MINT_REDEMPTIONS_ENABLED: "",
  CIRCLE_WALLETS_ACCOUNT_APPROVED: "",
  CIRCLE_GAS_STATION_ENABLED: "",
  CIRCLE_ACTIVATION_ENABLED: "",
  CIRCLE_EMERGENCY_DISABLED: "",
  CIRCLE_EXTERNAL_PROBES_ENABLED: "",
  CIRCLE_READONLY_VERIFICATION_PASSED: "",
  CIRCLE_WEBHOOK_ENDPOINT: "",
  CIRCLE_REQUEST_TIMEOUT_MS: "",
  CIRCLE_GET_RETRY_ATTEMPTS: "",
  CIRCLE_RECONCILIATION_INTERVAL_MINUTES: "",
  CIRCLE_CREDENTIALS_ROTATED_AT: "",
  CIRCLE_CPN_ACCOUNT_APPROVED: "",
  CIRCLE_CPN_ENABLED_CORRIDORS: "",
  CIRCLE_CPN_CURRENCIES: "",
  CRON_SECRET: "",
  DAMFI_INTERNAL_EMAILS: "",
};

const childCode = `
const { getRuntimeConfig } = await import(${JSON.stringify(pathToFileURL(resolve(root, "src/lib/env.ts")).href)});
const { getCircleConfig } = await import(${JSON.stringify(pathToFileURL(resolve(root, "src/lib/circle/config.ts")).href)});
const runtime = getRuntimeConfig();
const circle = getCircleConfig();
console.log(JSON.stringify({
  app: runtime.appUrl,
  environment: circle.environment,
  enabled: circle.wallets.enabled,
  configured: Boolean(circle.wallets.apiKey && circle.wallets.entitySecret),
  mint: circle.mint.enabled,
}));
`;

let failed = 0;
function run(name, overrides, expected) {
  const env = { ...process.env, ...base, ...overrides };
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined || value === null) delete env[key];
  }
  const result = spawnSync(
    process.execPath,
    ["--experimental-strip-types", "--no-warnings", "--input-type=module", "-e", childCode],
    { env, encoding: "utf8", cwd: root },
  );
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  if (expected.ok) {
    const pass = result.status === 0 && /"environment":"(sandbox|production)"/.test(result.stdout ?? "");
    console.log(`${pass ? "PASS" : "FAIL"}  ${name}`);
    if (!pass) {
      failed++;
      console.log((output.split("\n").find((line) => /Error|error/.test(line)) ?? output.slice(0, 300)).trim());
    }
    return;
  }
  const pass = result.status !== 0 && new RegExp(expected.error, "i").test(output);
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${pass ? ` — ${expected.error}` : ""}`);
  if (!pass) {
    failed++;
    console.log((output.split("\n").find((line) => /Error|error/.test(line)) ?? output.slice(0, 300)).trim());
  }
}

run("no Circle credentials is valid (wallets disabled)", {}, { ok: true });
run("sandbox accepts a TEST_API_KEY", {
  CIRCLE_ENV: "sandbox",
  CIRCLE_API_KEY: "TEST_API_KEY:key-id:secret",
}, { ok: true });
run("production accepts a LIVE_API_KEY", {
  CIRCLE_ENV: "production",
  CIRCLE_API_KEY: "LIVE_API_KEY:key-id:secret",
  APP_URL: "https://example.test",
}, { ok: true });
run("unknown environment is rejected", { CIRCLE_ENV: "staging" }, { ok: false, error: "CIRCLE_ENV" });
run("credentials without CIRCLE_ENV are rejected", {
  CIRCLE_ENV: "",
  CIRCLE_API_KEY: "TEST_API_KEY:key-id:secret",
}, { ok: false, error: "CIRCLE_ENV" });
run("testnet key in production is rejected", {
  CIRCLE_ENV: "production",
  CIRCLE_API_KEY: "TEST_API_KEY:key-id:secret",
}, { ok: false, error: "must start with LIVE_API_KEY" });
run("live key in sandbox is rejected", {
  CIRCLE_ENV: "sandbox",
  CIRCLE_API_KEY: "LIVE_API_KEY:key-id:secret",
}, { ok: false, error: "must start with TEST_API_KEY" });
run("malformed key is rejected", {
  CIRCLE_ENV: "sandbox",
  CIRCLE_API_KEY: "TEST_API_KEY-only",
}, { ok: false, error: "must start with" });
run("enabling wallets without credentials is rejected", {
  CIRCLE_ENV: "sandbox",
  CIRCLE_WALLETS_ENABLED: "true",
}, { ok: false, error: "requires CIRCLE_API_KEY" });
run("invalid entity secret is rejected", {
  CIRCLE_ENV: "sandbox",
  CIRCLE_API_KEY: "TEST_API_KEY:key-id:secret",
  CIRCLE_ENTITY_SECRET: "not-a-secret",
}, { ok: false, error: "CIRCLE_ENTITY_SECRET" });
run("invalid wallet set id is rejected", {
  CIRCLE_ENV: "sandbox",
  CIRCLE_API_KEY: "TEST_API_KEY:key-id:secret",
  CIRCLE_WALLET_SET_ID: "not-a-uuid",
}, { ok: false, error: "CIRCLE_WALLET_SET_ID" });
run("enabling Mint without a key is rejected", {
  CIRCLE_ENV: "sandbox",
  CIRCLE_MINT_ENABLED: "true",
}, { ok: false, error: "CIRCLE_MINT_API_KEY" });
run("enabling Mint without approval is rejected", {
  CIRCLE_ENV: "sandbox",
  CIRCLE_MINT_API_KEY: "mint-test-key",
  CIRCLE_MINT_ENABLED: "true",
}, { ok: false, error: "CIRCLE_MINT_ACCOUNT_APPROVED" });
run("production Wallets without activation is rejected", {
  CIRCLE_ENV: "production",
  CIRCLE_API_KEY: "LIVE_API_KEY:key-id:secret",
  CIRCLE_ENTITY_SECRET: "a".repeat(64),
  CIRCLE_WALLETS_ENABLED: "true",
  CIRCLE_WALLETS_ACCOUNT_APPROVED: "true",
}, { ok: false, error: "CIRCLE_ACTIVATION_ENABLED" });
run("production Wallets without account approval is rejected", {
  CIRCLE_ENV: "production",
  CIRCLE_API_KEY: "LIVE_API_KEY:key-id:secret",
  CIRCLE_ENTITY_SECRET: "a".repeat(64),
  CIRCLE_WALLETS_ENABLED: "true",
  CIRCLE_ACTIVATION_ENABLED: "true",
}, { ok: false, error: "CIRCLE_WALLETS_ACCOUNT_APPROVED" });
run("production Wallets with activation and approval is valid", {
  CIRCLE_ENV: "production",
  CIRCLE_API_KEY: "LIVE_API_KEY:key-id:secret",
  CIRCLE_ENTITY_SECRET: "a".repeat(64),
  CIRCLE_WALLETS_ENABLED: "true",
  CIRCLE_ACTIVATION_ENABLED: "true",
  CIRCLE_WALLETS_ACCOUNT_APPROVED: "true",
  APP_URL: "https://example.test",
}, { ok: true });
run("external probes without activation are rejected", {
  CIRCLE_ENV: "sandbox",
  CIRCLE_EXTERNAL_PROBES_ENABLED: "true",
}, { ok: false, error: "CIRCLE_ACTIVATION_ENABLED" });
run("invalid request timeout is rejected", {
  CIRCLE_ENV: "sandbox",
  CIRCLE_REQUEST_TIMEOUT_MS: "0",
}, { ok: false, error: "CIRCLE_REQUEST_TIMEOUT_MS" });
run("non-HTTPS production webhook is rejected", {
  CIRCLE_ENV: "production",
  CIRCLE_WEBHOOK_ENDPOINT: "http://example.test/api/webhooks/circle",
}, { ok: false, error: "CIRCLE_WEBHOOK_ENDPOINT" });
run("emergency disable is accepted", {
  CIRCLE_ENV: "sandbox",
  CIRCLE_EMERGENCY_DISABLED: "true",
}, { ok: true });
run("invalid internal email is rejected", {
  DAMFI_INTERNAL_EMAILS: "not-an-email",
}, { ok: false, error: "DAMFI_INTERNAL_EMAILS" });
run("missing database URL is rejected", {
  DATABASE_URL: "",
}, { ok: false, error: "DATABASE_URL" });

process.exitCode = failed ? 1 : 0;
console.log(failed ? `${failed} environment check(s) failed` : "All environment checks passed");
