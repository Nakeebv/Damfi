/**
 * Security boundary verification against the running application.
 * Uses a real customer session; no financial write is performed.
 *
 * Required env: VERIFY_EMAIL, VERIFY_PASSWORD
 */
import dotenv from "dotenv";
import pg from "pg";
import { request } from "playwright-core";

dotenv.config({ quiet: true });
const BASE = process.env.VERIFY_BASE_URL || "http://127.0.0.1:4310";
const EMAIL = process.env.VERIFY_EMAIL;
const PASSWORD = process.env.VERIFY_PASSWORD;
if (!EMAIL || !PASSWORD) {
  console.error("VERIFY_EMAIL and VERIFY_PASSWORD are required");
  process.exit(2);
}
let failed = 0;
const check = (name, ok, detail = "") => {
  console.log((ok ? "PASS" : "FAIL") + "  " + name + (detail ? " — " + detail : ""));
  if (!ok) failed++;
};

const api = await request.newContext({ baseURL: BASE });
try {
  const unauth = await api.get("/api/wallet");
  check("unauthenticated wallet is rejected", unauth.status() === 401, String(unauth.status()));
  const unauthTx = await api.get("/api/transactions");
  check("unauthenticated transactions are rejected", unauthTx.status() === 401, String(unauthTx.status()));
  const unauthFiat = await api.get("/api/receive/accounts");
  check("unauthenticated fiat accounts are rejected", unauthFiat.status() === 401, String(unauthFiat.status()));
  const unauthAdmin = await api.get("/admin");
  check("unauthenticated admin is not exposed", unauthAdmin.status() === 404, String(unauthAdmin.status()));
  const health = await api.get("/api/health");
  check("public health endpoint responds", health.status() === 200, String(health.status()));

  const login = await api.post("/api/auth/login", { data: { email: EMAIL, password: PASSWORD }, headers: { Origin: BASE } });
  check("customer login succeeds", login.status() === 200, String(login.status()));

  const wallet = await api.get("/api/wallet");
  const wbody = await wallet.json();
  check("authenticated wallet returns own balances", wallet.status() === 200 && typeof wbody.balances === "object", JSON.stringify(wbody.balances ?? {}));
  const adminAllowlist = (process.env.DAMFI_ADMIN_EMAILS || process.env.DAMFI_INTERNAL_EMAILS || "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  const customerAdmin = await api.get("/admin");
  const isAdmin = adminAllowlist.includes(EMAIL.toLowerCase());
  check(
    "customer cannot access admin page unless allowlisted",
    isAdmin ? customerAdmin.status() === 200 : customerAdmin.status() === 404,
    isAdmin ? "test account is an allowlisted admin" : String(customerAdmin.status()),
  );
  const customerAdminApi = await api.post("/api/admin/circle/withdrawals/00000000-0000-0000-0000-000000000000", {
    data: { action: "approve" },
    headers: { Origin: BASE },
  });
  check("customer cannot invoke an admin withdrawal action", customerAdminApi.status() === 401 || customerAdminApi.status() === 404, String(customerAdminApi.status()));

  const csrf = await api.post("/api/transfers/internal", {
    data: { to: "@kelechiobi3803", asset: "USD", amount: 1 },
    headers: { Origin: "https://evil.example", "Idempotency-Key": "security-csrf-test" },
  });
  check("cross-origin transfer is rejected", csrf.status() === 403, String(csrf.status()));

  const unsigned = await api.post("/api/webhooks/circle", { data: { version: 2 } });
  check("unsigned webhook is rejected", [401, 503].includes(unsigned.status()), String(unsigned.status()));
  const invalid = await api.post("/api/webhooks/circle", {
    data: { version: 2 },
    headers: { "x-circle-signature": "not-a-signature", "x-circle-key-id": "879dc113-5ca4-4ff7-a6b7-54652083fcf8" },
  });
  check("invalid webhook signature is rejected", [401, 503].includes(invalid.status()), String(invalid.status()));

  const noahUnsigned = await api.post("/api/webhooks/noah", { data: { EventType: "FiatDeposit", Data: {} } });
  check("unsigned Noah webhook is rejected", noahUnsigned.status() === 401, String(noahUnsigned.status()));
  const noahInvalid = await api.post("/api/webhooks/noah", {
    data: { EventType: "FiatDeposit", Data: {} },
    headers: { "webhook-signature": "not-a-signature" },
  });
  check("invalid Noah webhook signature is rejected", noahInvalid.status() === 401, String(noahInvalid.status()));

  const loginHeaders = await api.get("/login");
  const h = loginHeaders.headers();
  check("security headers present", h["x-content-type-options"] === "nosniff" && h["x-frame-options"] === "DENY" && Boolean(h["referrer-policy"]), JSON.stringify({ xcto: h["x-content-type-options"], xfo: h["x-frame-options"] }));
  const apiHeaders = await api.get("/api/wallet");
  check("authenticated API is not cacheable", (apiHeaders.headers()["cache-control"] || "").includes("no-store"), apiHeaders.headers()["cache-control"] || "missing");

  // Isolated login rate-limit bucket via forwarded IP; does not affect the real test IP.
  let limited = null;
  for (let i = 0; i < 31; i++) {
    const res = await api.post("/api/auth/login", {
      data: { email: "nobody@damfi.test", password: "wrong-password" },
      headers: { Origin: BASE, "x-forwarded-for": "203.0.113.77" },
    });
    limited = res.status();
  }
  check("login rate limit returns 429", limited === 429, String(limited));
} finally {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect().catch(() => null);
  await db.query("delete from rate_limit_buckets where key like 'login:203.0.113.77%'").catch(() => {});
  await db.end().catch(() => {});
  await api.dispose();
}
if (failed) process.exitCode = 1;
