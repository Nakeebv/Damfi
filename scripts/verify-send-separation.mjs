/**
 * Proves the internal Send flow is direct and quote-free, while bank/on-chain
 * flows are separate. No transfer is submitted; no ledger row changes.
 */
import fs from "node:fs";
import dotenv from "dotenv";
import pg from "pg";
import { chromium, request } from "playwright-core";

dotenv.config({ quiet: true });
const BASE = process.env.VERIFY_BASE_URL || "http://127.0.0.1:4310";
const EMAIL = process.env.VERIFY_EMAIL;
const PASSWORD = process.env.VERIFY_PASSWORD;
if (!EMAIL || !PASSWORD) { console.error("VERIFY_EMAIL and VERIFY_PASSWORD required"); process.exit(2); }

let failed = 0;
const check = (name, ok, detail = "") => { console.log((ok ? "PASS" : "FAIL") + "  " + name + (detail ? " — " + detail : "")); if (!ok) failed++; };

const internalSource = fs.readFileSync("src/app/api/transfers/internal/route.ts", "utf8");
const forbidden = ["circle/", "Circle", "prepare", "FormSession", "SignedQuote", "quote", "Quote", "payouts/prepare"];
const leaked = forbidden.filter((term) => internalSource.includes(term));
check("internal transfer route contains no provider/quote/prepare dependency", leaked.length === 0, leaked.join(", ") || "clean");

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const before = (await db.query("select (select count(*) from transactions) t, (select count(*) from journals) j, (select count(*) from balances) b")).rows[0];
const testUser = (await db.query("select id from users where email=$1", [EMAIL])).rows[0];
const originalRow = testUser
  ? (await db.query("select amount from balances where user_id=$1 and asset='USD'", [testUser.id])).rows[0]
  : undefined;
const originalBalance = originalRow?.amount ?? "0";
if (testUser) {
  await db.query(
    "insert into balances (user_id, asset, amount) values ($1, 'USD', 10) on conflict (user_id, asset) do update set amount = 10",
    [testUser.id],
  );
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" });
const page = await ctx.newPage();
const requests = [];
page.on("request", (r) => requests.push(r.url()));
try {
  await page.goto(BASE + "/login", { waitUntil: "networkidle" });
  await page.locator("input[type=email]").fill(EMAIL);
  await page.locator("input[type=password]").fill(PASSWORD);
  await page.locator("button[type=submit]").click();
  await page.waitForURL(BASE + "/app", { timeout: 20000 });

  await page.goto(BASE + "/app/send", { waitUntil: "networkidle" });
  await page.locator("#recipient").fill("@kelechiobi3803");
  await page.locator("input[inputmode=decimal], #amount").first().fill("1");
  requests.length = 0;
  await page.getByRole("button", { name: /Review transfer/i }).click();
  await page.waitForTimeout(600);
  const text = await page.locator("body").innerText();
  const directReview = /you are sending/i.test(text) || text.includes("Send USD") || text.includes("Send $1");
  check("Send review is a direct transfer", directReview && !/Get quote|FormSession|SignedQuote/i.test(text), "review rendered");
  const financialApiRequests = requests.filter((u) => u.includes("/api/transfers") || u.includes("/api/payouts") || u.includes("/api/crypto"));
  check("Send review made no internal API/payout/quote request", financialApiRequests.length === 0, financialApiRequests.join(", ") || "none");
  fs.mkdirSync("docs/screenshots-send", { recursive: true });
  await page.screenshot({ path: "docs/screenshots-send/send-review.png", fullPage: true });

  await page.goto(BASE + "/app/send/bank", { waitUntil: "networkidle" });
  const bankText = await page.locator("body").innerText();
  check("bank payout is a separate route with an accurate unavailable state", /Bank payout/i.test(bankText) && /aren't available|not available/i.test(bankText), "separate");
  await page.screenshot({ path: "docs/screenshots-send/bank-payout.png", fullPage: true });

  await page.goto(BASE + "/app/send/onchain", { waitUntil: "networkidle" });
  const chainText = await page.locator("body").innerText();
  check("USDC withdrawal is a separate route", /Withdraw USDC/i.test(chainText), "separate");
  await page.screenshot({ path: "docs/screenshots-send/onchain-withdraw.png", fullPage: true });
} finally {
  await browser.close();
  if (testUser) {
    if (originalRow) {
      await db.query("update balances set amount=$2 where user_id=$1 and asset='USD'", [testUser.id, originalBalance]);
    } else {
      await db.query("delete from balances where user_id=$1 and asset='USD'", [testUser.id]);
    }
  }
}

const api = await request.newContext({ baseURL: BASE });
try {
  await api.post("/api/auth/login", { data: { email: EMAIL, password: PASSWORD }, headers: { Origin: BASE } });
  const replay = await api.post("/api/transfers/internal", {
    data: { to: "@kelechiobi3803", asset: "USD", amount: 1250, note: "Sandbox P2P verification" },
    headers: { Origin: BASE, "Content-Type": "application/json", "Idempotency-Key": "p2p-clean-1796507771263-a" },
  });
  const replayBody = await replay.json();
  check("idempotent replay returns duplicate", replay.status() === 200 && replayBody.duplicate === true, JSON.stringify(replayBody));
  const self = await api.post("/api/transfers/internal", { data: { to: "@sandboxteste6523", asset: "USD", amount: 1 }, headers: { Origin: BASE, "Idempotency-Key": "send-separation-self" } });
  check("self-transfer rejected", self.status() === 400, String(self.status()));
  const invalid = await api.post("/api/transfers/internal", { data: { to: "@does-not-exist", asset: "USD", amount: 1 }, headers: { Origin: BASE, "Idempotency-Key": "send-separation-invalid" } });
  check("invalid recipient rejected", invalid.status() === 404, String(invalid.status()));
  const over = await api.post("/api/transfers/internal", { data: { to: "@kelechiobi3803", asset: "USD", amount: 999999 }, headers: { Origin: BASE, "Idempotency-Key": "send-separation-over" } });
  check("insufficient balance rejected", over.status() === 400, String(over.status()));
} finally {
  await api.dispose();
}
const after = (await db.query("select (select count(*) from transactions) t, (select count(*) from journals) j, (select count(*) from balances) b")).rows[0];
await db.end();
check("no financial rows were created by the test", JSON.stringify(before) === JSON.stringify(after), JSON.stringify({ before, after }));
if (failed) process.exitCode = 1;
