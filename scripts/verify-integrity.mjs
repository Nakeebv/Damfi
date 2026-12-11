/**
 * Runtime integrity check against a running DamFi instance.
 *
 * It verifies that unavailable provider operations stay unavailable, that
 * unsigned webhooks are rejected, that a new account starts at zero, and that
 * the internal ledger transfer debits and credits atomically. The only balance
 * it writes is a temporary test fixture, removed in `finally`.
 *
 * Usage:
 *   npm run preview            # or another URL in PREVIEW_URL
 *   npm run verify:integrity
 */
import { request } from "playwright-core";
import { Client } from "pg";
import dotenv from "dotenv";

dotenv.config();

const base = (process.env.PREVIEW_URL || "http://127.0.0.1:4311").replace(/\/$/, "");
const authState = process.env.TEST_AUTH_STATE || "tests/.auth/ada.json";
const stage = (name, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) process.exitCode = 1;
};

const db = new Client({ connectionString: process.env.DATABASE_URL });
await db.connect();

const api = await request.newContext({ baseURL: base, storageState: authState });
const anon = await request.newContext({ baseURL: base });
const marker = `integrity-${Date.now()}`;
let createdEmail = null;

try {
  const { rows: adaRows } = await db.query("select id, tag from users where email = $1", ["ada@damfi.test"]);
  const { rows: kelechiRows } = await db.query("select id, tag from users where email = $1", ["kelechi@damfi.test"]);
  if (!adaRows.length || !kelechiRows.length) throw new Error("test customers are missing; run the Playwright auth setup first");
  const ada = adaRows[0];
  const kelechi = kelechiRows[0];

  const resetFinancials = async () => {
    await db.query("delete from transactions where user_id = any($1::uuid[])", [[ada.id, kelechi.id]]);
    await db.query("delete from balances where user_id = any($1::uuid[])", [[ada.id, kelechi.id]]);
  };
  await resetFinancials();

  // A new account starts at zero: no seed, no fixture balance.
  createdEmail = `verify-${Date.now()}@damfi.test`;
  const signup = await anon.post("/api/auth/signup", {
    data: { fullName: "Verification Account", email: createdEmail, password: "Password123!", country: "NG" },
    headers: { Origin: base },
  });
  stage("signup succeeds", signup.status() === 200, `HTTP ${signup.status()}`);
  const fresh = await anon.get("/api/wallet");
  const freshWallet = await fresh.json();
  const freshTotal = Object.values(freshWallet.balances ?? {}).reduce((sum, n) => sum + Number(n), 0);
  stage("new account starts with zero balance", freshTotal === 0, `total ${freshTotal}`);
  stage("new account has no receiving accounts", (freshWallet.accounts ?? []).length === 0);
  stage("new account has no activity", (freshWallet.recent ?? []).length === 0);

  // Provider-backed operations are refused, not simulated.
  const gated = [
    ["receiving accounts", "/api/receive/accounts", { currency: "USD" }],
    ["identity verification", "/api/kyc", {}],
    ["payouts", "/api/payouts", { country: "NG", currency: "NGN", fiatAmount: 1000 }],
    ["on-chain withdrawal", "/api/transfers/crypto", { asset: "USDC", network: "Base", address: "0x1234567890abcdef1234567890abcdef12345678", amount: 1 }],
    ["conversion", "/api/swap", {}],
    ["bill payments", "/api/bills", {}],
  ];
  for (const [name, path, data] of gated) {
    const response = await api.post(path, { data, headers: { Origin: base } });
    const body = await response.text();
    const status = response.status();
    const refused = status === 501 || status === 503;
    const leaked = /NOAH_|NOAH_API_KEY|not configured|ENOENT|ECONNREFUSED/i.test(body);
    stage(`${name} stays unavailable`, refused && !leaked, `HTTP ${status}`);
  }

  // Webhooks require a signature.
  const webhook = await anon.post("/api/webhooks/noah", {
    data: { EventType: "FiatDeposit", Data: { ID: marker } },
    headers: { "content-type": "application/json" },
  });
  stage("unsigned webhook is rejected", webhook.status() === 401, `HTTP ${webhook.status()}`);

  // Conditional debit: a transfer larger than the balance must fail.
  await resetFinancials();
  const overdraft = await api.post("/api/transfers/internal", {
    data: { to: kelechi.tag, asset: "USD", amount: 100, note: marker },
    headers: { Origin: base },
  });
  stage("overdraft is refused", overdraft.status() === 400, `HTTP ${overdraft.status()}`);

  // Temporary ledger fixture for the internal transfer check.
  await db.query(
    "insert into balances (user_id, asset, amount) values ($1, 'USD', 10) on conflict (user_id, asset) do update set amount = excluded.amount",
    [ada.id],
  );

  const transfer = await api.post("/api/transfers/internal", {
    data: { to: kelechi.tag, asset: "USD", amount: 1.25, note: marker },
    headers: { Origin: base },
  });
  stage("internal transfer succeeds", transfer.status() === 200, `HTTP ${transfer.status()}`);

  const { rows: balances } = await db.query(
    "select user_id, asset, amount from balances where user_id = any($1::uuid[]) order by user_id, asset",
    [[ada.id, kelechi.id]],
  );
  const adaBalance = Number(balances.find((b) => b.user_id === ada.id && b.asset === "USD")?.amount ?? 0);
  const kelechiBalance = Number(balances.find((b) => b.user_id === kelechi.id && b.asset === "USD")?.amount ?? 0);
  stage("sender is debited", adaBalance === 8.75, `USD ${adaBalance}`);
  stage("recipient is credited", kelechiBalance === 1.25, `USD ${kelechiBalance}`);

  const { rows: ledgerRows } = await db.query(
    "select user_id, kind, amount, status, meta from transactions where user_id = any($1::uuid[]) and meta->>'note' = $2",
    [[ada.id, kelechi.id], marker],
  );
  stage("both sides have a ledger row", ledgerRows.length === 2, `${ledgerRows.length} rows`);
  stage("ledger amounts are signed", ledgerRows.some((r) => Number(r.amount) === -1.25) && ledgerRows.some((r) => Number(r.amount) === 1.25));

  const health = await anon.get("/api/health");
  const healthBody = await health.json();
  stage("database health endpoint", health.status() === 200 && healthBody.ok === true);

  // The customer-facing wallet must not expose the fixture figures in its
  // presentation; the API values are the ledger values.
  const wallet = await api.get("/api/wallet");
  const walletBody = await wallet.json();
  stage("wallet reports the ledger value", Number(walletBody.balances?.USD) === 8.75, `USD ${walletBody.balances?.USD}`);
} finally {
  await db.query("delete from transactions where meta->>'note' = $1", [marker]);
  await db.query(
    "delete from balances where user_id in (select id from users where email = any($1::text[]))",
    [["ada@damfi.test", "kelechi@damfi.test"]],
  );
  if (createdEmail) await db.query("delete from users where email = $1", [createdEmail]);
  await db.end();
  await api.dispose();
  await anon.dispose();
}
