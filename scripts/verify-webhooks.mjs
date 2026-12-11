/**
 * Webhook cryptography and ledger verification.
 *
 * This is a local integration test, not a provider sandbox test. It starts the
 * production build with a generated ES384 key pair configured through the
 * documented NOAH_WEBHOOK_PUBLIC_KEY override, then signs raw webhook bodies
 * exactly as Noah documents (ECDSA/SHA-384, base64, `Webhook-Signature`).
 *
 * It verifies:
 *   - a correctly signed FiatDeposit webhook credits the ledger and records a
 *     completed transaction;
 *   - replaying the same event is deduplicated and cannot credit twice;
 *   - a later contradicting event cannot reverse a settled credit;
 *   - an unsigned or tampered body is rejected with 401;
 *   - a signed Customer webhook updates verification state;
 *   - test state is cleaned up.
 *
 * Usage:
 *   npm run build
 *   npm run verify:webhooks
 */
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import { request } from "playwright-core";
import { Client } from "pg";
import dotenv from "dotenv";

dotenv.config();

const PORT = Number(process.env.WEBHOOK_TEST_PORT || 4314);
const BASE = `http://127.0.0.1:${PORT}`;
const EMAIL = `webhook-verify-${Date.now()}@damfi.test`;
const PASSWORD = "Password123!";

const { privateKey, publicKey } = crypto.generateKeyPairSync("ec", { namedCurve: "secp384r1" });
const publicPem = publicKey.export({ type: "spki", format: "pem" });
const privatePem = privateKey.export({ type: "pkcs8", format: "pem" });

const stage = (name, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) process.exitCode = 1;
};

const server = spawn("npm", ["run", "start", "--", "-p", String(PORT)], {
  env: {
    ...process.env,
    NOAH_ENV: "sandbox",
    NOAH_API_KEY: "",
    NOAH_BASE_URL: "",
    NOAH_SIGNING_PRIVATE_KEY: "",
    NOAH_WEBHOOK_PUBLIC_KEY: publicPem,
    DAMFI_INTERNAL_EMAILS: "",
  },
  stdio: ["ignore", "pipe", "pipe"],
});
server.stdout.on("data", () => {});
server.stderr.on("data", (chunk) => {
  const text = chunk.toString();
  if (!/COOKIE_SECURE|NO_COLOR|FORCE_COLOR|trace-warnings/.test(text)) process.stderr.write(text);
});

async function waitForServer() {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${BASE}/api/health`);
      if (response.ok) return;
    } catch {
      /* not ready */
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error("the production server did not become ready");
}

// Noah's documented verification example decodes the header and calls
// crypto.verify() with its default DER ECDSA encoding, so the test signs DER.
const sign = (raw) => crypto.sign("sha384", Buffer.from(raw), privatePem).toString("base64");

const db = new Client({ connectionString: process.env.DATABASE_URL });
const api = await request.newContext({ baseURL: BASE });
let userId = null;

async function postWebhook(raw, signature) {
  return api.post("/api/webhooks/noah", {
    headers: {
      "content-type": "application/json",
      ...(signature ? { "webhook-signature": signature } : {}),
    },
    data: raw,
  });
}

try {
  await waitForServer();
  await db.connect();

  const signup = await api.post("/api/auth/signup", {
    data: { fullName: "Webhook Verification", email: EMAIL, password: PASSWORD, country: "NG" },
    headers: { Origin: BASE },
  });
  stage("create a clean test customer", signup.ok(), `HTTP ${signup.status()}`);
  const login = await api.post("/api/auth/login", { data: { email: EMAIL, password: PASSWORD }, headers: { Origin: BASE } });
  stage("test customer can sign in", login.ok(), `HTTP ${login.status()}`);

  const wallet = await (await api.get("/api/wallet")).json();
  userId = wallet.user.id;
  const depositId = crypto.randomUUID();

  const depositEvent = {
    EventType: "FiatDeposit",
    EventVersion: 7,
    Data: {
      ID: depositId,
      CustomerID: userId,
      FiatCurrency: "USD",
      FiatAmount: "5.25",
      Status: "Settled",
      PaymentMethodType: "BankAch",
      Reference: "webhook-verification",
      Sender: { FullName: "Local Signature Test" },
    },
  };
  const depositRaw = JSON.stringify(depositEvent);

  const unsigned = await postWebhook(depositRaw, null);
  stage("unsigned webhook rejected", unsigned.status() === 401, `HTTP ${unsigned.status()}`);

  const tampered = await postWebhook(depositRaw.replace("5.25", "5000"), sign(depositRaw));
  stage("tampered body rejected", tampered.status() === 401, `HTTP ${tampered.status()}`);

  const accepted = await postWebhook(depositRaw, sign(depositRaw));
  stage("signed FiatDeposit accepted", accepted.ok(), `HTTP ${accepted.status()}`);

  const afterCredit = await (await api.get("/api/wallet")).json();
  stage("settled deposit credits the ledger", Number(afterCredit.balances.USD) === 5.25, `USD ${afterCredit.balances.USD}`);
  stage(
    "deposit is recorded as completed",
    afterCredit.recent.some((row) => row.status === "completed" && Number(row.amount) === 5.25),
  );

  const replay = await postWebhook(depositRaw, sign(depositRaw));
  const replayBody = await replay.json();
  stage("replay is deduplicated", replay.ok() && replayBody.duplicate === true, JSON.stringify(replayBody));
  const afterReplay = await (await api.get("/api/wallet")).json();
  stage("replay cannot credit twice", Number(afterReplay.balances.USD) === 5.25, `USD ${afterReplay.balances.USD}`);

  const contradictions = JSON.stringify({
    ...depositEvent,
    EventVersion: 8,
    Data: { ...depositEvent.Data, Status: "Failed" },
  });
  const contradicting = await postWebhook(contradictions, sign(contradictions));
  stage("contradicting event is accepted but inert", contradicting.ok(), `HTTP ${contradicting.status()}`);
  const afterContradiction = await (await api.get("/api/wallet")).json();
  stage("settled credit is not reversed", Number(afterContradiction.balances.USD) === 5.25, `USD ${afterContradiction.balances.USD}`);

  const customerRaw = JSON.stringify({
    EventType: "Customer",
    EventVersion: 1,
    Data: { CustomerID: userId, Verifications: { Status: "Approved" } },
  });
  const customer = await postWebhook(customerRaw, sign(customerRaw));
  stage("signed Customer webhook accepted", customer.ok(), `HTTP ${customer.status()}`);
  const afterCustomer = await (await api.get("/api/wallet")).json();
  stage("verification state updated", afterCustomer.user.kycStatus === "verified", afterCustomer.user.kycStatus);

  const { rows: ledger } = await db.query(
    "select count(*)::int as n from transactions where user_id = $1 and noah_ref = $2",
    [userId, depositId],
  );
  stage("exactly one ledger row exists", ledger[0].n === 1, `${ledger[0].n} row(s)`);

  console.log("\nWebhook signature, deduplication and ledger tests completed.");
} finally {
  try {
    if (userId) {
      const tx = await db.query("select id, meta->>'journalId' as journal_id from transactions where user_id = $1", [userId]);
      const journalIds = tx.rows.map((row) => row.journal_id).filter(Boolean);
      await db.query("delete from journal_entries where journal_id = any($1::uuid[]) or account_id in (select id from ledger_accounts where owner_user_id = $2)", [journalIds, userId]);
      await db.query("delete from journals where id = any($1::uuid[]) or metadata->>'transactionId' in (select id::text from transactions where user_id = $2)", [journalIds, userId]);
      await db.query("delete from ledger_accounts where owner_user_id = $1", [userId]);
      await db.query("delete from webhook_events where payload->'Data'->>'CustomerID' = $1", [userId]);
      await db.query("delete from balances where user_id = $1", [userId]);
      await db.query("delete from transactions where user_id = $1", [userId]);
      await db.query("delete from users where id = $1", [userId]);
    }
    await db.query("delete from webhook_events where payload->'Data'->>'Reference' = 'webhook-verification'");
    await db.query("delete from users where email = $1", [EMAIL]);
  } catch (error) {
    console.error("webhook test cleanup warning:", error instanceof Error ? error.message : error);
  }
  await db.end().catch(() => {});
  await api.dispose();
  server.kill("SIGTERM");
  await new Promise((resolve) => setTimeout(resolve, 500));
  server.kill("SIGKILL");
}
