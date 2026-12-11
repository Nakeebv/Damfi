/**
 * Provider-free Standard-workflow readiness tests.
 * Inserts a synthetic expired quote, verifies server-side expiry rejection, then
 * removes it. No provider write, no ledger posting, no fake RuleID/address.
 */
import dotenv from "dotenv";
import pg from "pg";
import { request } from "playwright-core";
dotenv.config({ quiet: true });
const BASE = process.env.VERIFY_BASE_URL || "http://127.0.0.1:4310";
const EMAIL = process.env.VERIFY_EMAIL;
const PASSWORD = process.env.VERIFY_PASSWORD;
if (!EMAIL || !PASSWORD) { console.error("VERIFY_EMAIL and VERIFY_PASSWORD required"); process.exit(2); }
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
let failed = 0;
const check = (name, ok, detail = "") => { console.log((ok ? "PASS" : "FAIL") + "  " + name + (detail ? " — " + detail : "")); if (!ok) failed++; };
let quoteId = null;
try {
  const user = (await db.query("select id from users where email=$1", [EMAIL])).rows[0];
  if (!user) throw new Error("test customer not found");
  const inserted = await db.query(
    "insert into provider_quotes (user_id,channel_id,form_session_id,crypto_currency,fiat_currency,fiat_amount,signed_quote,expiry,status) values ($1,'test-channel','00000000-0000-4000-8000-000000000001','USDC_TEST','USD','1','opaque-test-not-a-provider-quote',now() - interval '1 hour','active') returning id",
    [user.id],
  );
  quoteId = inserted.rows[0].id;
  const api = await request.newContext({ baseURL: BASE });
  await api.post("/api/auth/login", { data: { email: EMAIL, password: PASSWORD }, headers: { Origin: BASE } });
  const expired = await api.post("/api/crypto/workflows", { data: { quoteId, sourceAddress: "0x1111111111111111111111111111111111111111", network: "Base" }, headers: { Origin: BASE } });
  check("expired quote is rejected before provider call", expired.status() === 409, String(expired.status()));
  const list = await api.get("/api/crypto/workflows");
  const body = await list.json();
  check("workflow list returns no signed quote", list.status() === 200 && !JSON.stringify(body).includes("opaque-test"), String(list.status()));
  await api.dispose();
} finally {
  if (quoteId) await db.query("delete from provider_quotes where id=$1", [quoteId]).catch(() => {});
  await db.end();
}
if (failed) process.exitCode = 1;
