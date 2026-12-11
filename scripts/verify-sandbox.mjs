/**
 * Noah sandbox connectivity check.
 *
 * This script is deliberately sandbox-only. It refuses to run when NOAH_ENV is
 * production, so a production credential can never be sent to a sandbox host
 * (or used by a test script). It uses the documented `X-Api-Key` and
 * `Api-Signature` contract and only performs read-only requests.
 *
 * Usage:
 *   npm run verify:sandbox
 *
 * Required for a live check:
 *   NOAH_ENV=sandbox
 *   NOAH_API_KEY=apikey_sandbox_…
 * Optional:
 *   NOAH_SIGNING_PRIVATE_KEY=…  (required only if the sandbox key has a signing public key)
 */
import crypto from "node:crypto";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });
dotenv.config();

const stage = process.env.NOAH_ENV?.trim().toLowerCase();
const apiKey = process.env.NOAH_API_KEY?.trim();
const privateKey = process.env.NOAH_SIGNING_PRIVATE_KEY?.replace(/\\n/g, "\n");
const baseUrl = (process.env.NOAH_BASE_URL || "https://api.sandbox.noah.com/v1").replace(/\/$/, "");

if (stage !== "sandbox") {
  console.log(`REFUSED  NOAH_ENV=${stage || "(unset)"}; this script only runs against the sandbox.`);
  process.exitCode = 1;
  process.exit();
}
if (!baseUrl.startsWith("https://api.sandbox.noah.com/v1")) {
  console.log(`REFUSED  NOAH_BASE_URL is not the documented sandbox host (${baseUrl}).`);
  process.exitCode = 1;
  process.exit();
}
if (!apiKey) {
  console.log("BLOCKED  sandbox provider test not executed.");
  console.log("         Set NOAH_API_KEY to an apikey_sandbox_… key in .env.local.");
  console.log("         Add NOAH_SIGNING_PRIVATE_KEY if that key has a signing public key.");
  console.log("         No request was sent and no result is claimed.");
  process.exit(0);
}
if (!apiKey.startsWith("apikey_sandbox_")) {
  console.log("REFUSED  NOAH_API_KEY is not a sandbox key (expected apikey_sandbox_…).");
  process.exitCode = 1;
  process.exit();
}

const b64url = (input) => Buffer.from(input).toString("base64url");

function signature(method, path) {
  if (!privateKey) return null;
  const key = crypto.createPrivateKey(privateKey);
  const curve = key.asymmetricKeyDetails?.namedCurve;
  const alg = curve === "prime256v1" || curve === "P-256" ? "ES256" : "ES384";
  const iat = Math.floor(Date.now() / 1000);
  const payload = { aud: "https://api.noah.com", iat, exp: iat + 5 * 60, method, path };
  const data = `${b64url(JSON.stringify({ alg, typ: "JWT" }))}.${b64url(JSON.stringify(payload))}`;
  const sig = crypto.sign(alg === "ES384" ? "sha384" : "sha256", Buffer.from(data), {
    key,
    dsaEncoding: "ieee-p1363",
  });
  return `${data}.${b64url(sig)}`;
}

async function read(path, name, expectedStatus = 200) {
  const started = Date.now();
  const headers = { Accept: "application/json", "X-Api-Key": apiKey };
  const jwt = signature("GET", new URL(baseUrl + path).pathname);
  if (jwt) headers["Api-Signature"] = jwt;
  try {
    const response = await fetch(baseUrl + path, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(15_000),
    });
    const elapsed = Date.now() - started;
    const text = await response.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* non-JSON */ }
    let detail = "";
    if (json && Array.isArray(json.Items)) {
      detail = ` · ${json.Items.length} item(s)${json.PageToken ? " · PageToken present" : " · no PageToken"}`;
    } else if (json && typeof json === "object") {
      detail = json.Detail ? ` · ${String(json.Detail).slice(0, 120)}` : ` · ${Object.keys(json).length} field(s)`;
      if (json.Type) detail += ` · Type ${json.Type}`;
    }
    const matched = response.status === expectedStatus;
    console.log(`${matched ? "PASS" : "FAIL"}  ${name} · HTTP ${response.status} · ${elapsed}ms${detail}`);
    if (!matched) {
      const providerDetail =
        json && (json.Detail || json.Message || json.Title || json.Type);
      console.log(`         provider response: ${String(providerDetail || response.statusText).slice(0, 160)}`);
      process.exitCode = 1;
    }
  } catch (error) {
    console.log(`FAIL  ${name} · ${error instanceof Error ? error.name : "request failed"}`);
    process.exitCode = 1;
  }
}

console.log(`Sandbox host: ${baseUrl}`);
console.log(`Signing: ${privateKey ? "Api-Signature (ES384/ES256)" : "unsigned sandbox key"}`);
await read("/balances?PageSize=1", "authentication + balance read + pagination");
await read("/channels/sell/countries", "payout country read");
await read("/customers?PageSize=1", "customer list + pagination");
await read("/virtual-accounts?PageSize=1", "virtual account list + pagination");
await read("/transactions?PageSize=1&SortDirection=DESC", "transaction list + pagination");
await read("/customers/00000000-0000-4000-8000-000000000000", "error envelope contract", 404);
console.log("Not tested here: provider-triggered signed webhooks, customer creation, deposits and write operations.");
