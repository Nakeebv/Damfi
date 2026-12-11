/**
 * Environment validation tests.
 *
 * Each case starts a fresh Node process, imports the real env module and tests
 * one valid or invalid configuration. No provider credentials are required and
 * no secret is printed.
 */
import { spawnSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
import dotenv from "dotenv";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
dotenv.config({ path: resolve(root, ".env.local") });
dotenv.config({ path: resolve(root, ".env") });

const base = {
  DATABASE_URL: process.env.DATABASE_URL,
  APP_URL: process.env.APP_URL || "http://localhost:3000",
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  NODE_ENV: "test",
  COOKIE_SECURE: "false",
  NOAH_ENV: "sandbox",
  NOAH_API_KEY: "",
  NOAH_SIGNING_PRIVATE_KEY: "",
  NOAH_WEBHOOK_PUBLIC_KEY: "",
  NOAH_BASE_URL: "",
  NOAH_SETTLEMENT_ADDRESS: "",
  NOAH_DEPOSIT_NETWORK: "Base",
  DAMFI_DEPOSIT_FEE_PCT: "",
  DAMFI_INTERNAL_EMAILS: "",
};

const { privateKey } = generateKeyPairSync("ec", { namedCurve: "secp384r1" });
const signingPem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();

const entry = pathToFileURL(resolve(root, "src/lib/env.ts")).href;
const childCode = `
import { getRuntimeConfig } from ${JSON.stringify(entry)};
const config = getRuntimeConfig();
console.log(JSON.stringify({ env: config.provider.environment, configured: config.provider.configured }));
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
    const pass = result.status === 0 && /"env":"(sandbox|production)"/.test(result.stdout ?? "");
    console.log(`${pass ? "PASS" : "FAIL"}  ${name}`);
    if (!pass) failed++;
    return;
  }
  const pass = result.status !== 0 && new RegExp(expected.error, "i").test(output);
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${pass ? ` — ${expected.error}` : ""}`);
  if (!pass) {
    failed++;
    console.log((output.split("\n").find((l) => /Error|error/.test(l)) ?? output.slice(0, 200)).trim());
  }
}

run("sandbox without credentials is valid (provider disabled)", {}, { ok: true });
run("sandbox accepts a sandbox key without signing", {
  NOAH_API_KEY: "apikey_sandbox_test",
}, { ok: true });
run("sandbox accepts the documented base URL", {
  NOAH_API_KEY: "apikey_sandbox_test",
  NOAH_BASE_URL: "https://api.sandbox.noah.com/v1",
}, { ok: true });
run("production accepts a prod key with signing", {
  NOAH_ENV: "production",
  NOAH_API_KEY: "apikey_prod_test",
  NOAH_SIGNING_PRIVATE_KEY: signingPem,
}, { ok: true });

run("unknown environment is rejected", { NOAH_ENV: "staging" }, { ok: false, error: "NOAH_ENV" });
run("missing NOAH_ENV with a key is rejected", {
  NOAH_ENV: "",
  NOAH_API_KEY: "apikey_sandbox_test",
  NODE_ENV: "production",
}, { ok: false, error: "NOAH_ENV" });
run("sandbox key in production is rejected", {
  NOAH_ENV: "production",
  NOAH_API_KEY: "apikey_sandbox_test",
  NOAH_SIGNING_PRIVATE_KEY: signingPem,
}, { ok: false, error: "does not belong" });
run("production key in sandbox is rejected", {
  NOAH_ENV: "sandbox",
  NOAH_API_KEY: "apikey_prod_test",
}, { ok: false, error: "does not belong" });
run("production key without signing is rejected", {
  NOAH_ENV: "production",
  NOAH_API_KEY: "apikey_prod_test",
}, { ok: false, error: "NOAH_SIGNING_PRIVATE_KEY" });
run("sandbox pointing at production is rejected", {
  NOAH_API_KEY: "apikey_sandbox_test",
  NOAH_BASE_URL: "https://api.noah.com/v1",
}, { ok: false, error: "NOAH_BASE_URL" });
run("production pointing at sandbox is rejected", {
  NOAH_ENV: "production",
  NOAH_API_KEY: "apikey_prod_test",
  NOAH_SIGNING_PRIVATE_KEY: signingPem,
  NOAH_BASE_URL: "https://api.sandbox.noah.com/v1",
}, { ok: false, error: "NOAH_BASE_URL" });
run("invalid webhook public key is rejected", {
  NOAH_API_KEY: "apikey_sandbox_test",
  NOAH_WEBHOOK_PUBLIC_KEY: "not-a-pem",
}, { ok: false, error: "NOAH_WEBHOOK_PUBLIC_KEY" });
run("invalid internal email is rejected", {
  DAMFI_INTERNAL_EMAILS: "not-an-email",
}, { ok: false, error: "DAMFI_INTERNAL_EMAILS" });
run("missing database URL is rejected", {
  DATABASE_URL: "",
}, { ok: false, error: "DATABASE_URL" });

process.exitCode = failed ? 1 : 0;
console.log(failed ? `${failed} environment check(s) failed` : "All environment checks passed");
