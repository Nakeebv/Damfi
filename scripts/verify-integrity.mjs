/**
 * Safe integrity verification.
 *
 * This script NEVER touches the application database. It creates a uniquely
 * named disposable PostgreSQL database on the local development server, applies
 * migrations, starts a temporary app instance against it, runs read/write
 * integrity checks there, and drops the database afterwards.
 *
 * Required:
 *   DAMFI_INTEGRITY_TEST=1
 *   DATABASE_URL=<local development database used only to create the disposable DB>
 *   npm run build
 *
 * Refuses production, non-loopback hosts, shared/production-looking database
 * names, and any invocation without the explicit test flag. The old destructive
 * behaviour (deleting rows from shared users) has been removed.
 */
import { spawn } from "node:child_process";
import { Client } from "pg";
import { request } from "playwright-core";
import dotenv from "dotenv";

dotenv.config({ quiet: true });

const refuse = (message) => {
  console.error(`REFUSED: ${message}`);
  process.exit(2);
};

if (process.env.DAMFI_INTEGRITY_TEST !== "1") {
  refuse("DAMFI_INTEGRITY_TEST=1 is required; this command is destructive only to its own disposable database");
}
if (process.env.NODE_ENV === "production") {
  refuse("NODE_ENV=production is not permitted");
}

const rawBaseUrl = process.env.DATABASE_URL;
if (!rawBaseUrl) refuse("DATABASE_URL is required to create the disposable test database");

let baseUrl;
try {
  baseUrl = new URL(rawBaseUrl);
} catch {
  refuse("DATABASE_URL must be a valid PostgreSQL URL");
}
if (!/^postgres(ql)?:$/.test(baseUrl.protocol)) refuse("DATABASE_URL must be a PostgreSQL URL");

const baseDatabase = decodeURIComponent(baseUrl.pathname.replace(/^\//, ""));
if (!/^damfi(?:_dev|_test|_local)?$/.test(baseDatabase)) {
  refuse(`DATABASE_URL must name a local development database (damfi / damfi_dev / damfi_test), received "${baseDatabase}"`);
}
if (!["127.0.0.1", "localhost", "::1", "[::1]"].includes(baseUrl.hostname)) {
  refuse("the disposable database must be created on a loopback PostgreSQL server");
}
if (/prod|production|live/i.test(`${baseUrl.hostname}${baseDatabase}`)) {
  refuse("production-looking database target is refused");
}

const databaseName = `damfi_integrity_test_${Date.now()}`;
if (!/^damfi_integrity_test_\d{10,}$/.test(databaseName)) {
  refuse("generated disposable database name is invalid");
}

const adminUrl = new URL(baseUrl);
adminUrl.pathname = "/postgres";
const disposableUrl = new URL(baseUrl);
disposableUrl.pathname = `/${databaseName}`;

const admin = new Client({ connectionString: adminUrl.toString() });
const testDb = new Client({ connectionString: disposableUrl.toString() });
// A forced database drop closes server-side connections; consume those errors
// instead of letting an unhandled pg event crash cleanup.
testDb.on("error", () => {});
admin.on("error", () => {});
const port = 4399;
let server = null;
let created = false;
let failed = 0;

const stage = (name, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failed += 1;
};

function runCommand(command, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      env: { ...process.env, ...env },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    child.stdout.on("data", (chunk) => {
      output += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      output += chunk.toString();
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve(output);
      else reject(new Error(`${command} exited ${code}: ${output.slice(-1200)}`));
    });
  });
}

async function waitForHealth() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (response.ok) return true;
    } catch {
      /* server is starting */
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

async function stopServer() {
  if (!server) return;
  server.kill("SIGTERM");
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      server?.kill("SIGKILL");
      resolve();
    }, 5000);
    server.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
  });
  server = null;
}

try {
  await admin.connect();
  const identity = await admin.query("select current_database() as name");
  if (identity.rows[0]?.name !== "postgres") {
    throw new Error("admin connection did not select the postgres maintenance database");
  }

  await admin.query(`create database "${databaseName}"`);
  created = true;
  console.log(`PASS  disposable database created — ${databaseName}`);

  await runCommand(
    process.platform === "win32" ? "npx.cmd" : "npx",
    ["drizzle-kit", "migrate"],
    { DATABASE_URL: disposableUrl.toString(), NODE_ENV: "test" },
  );
  await testDb.connect();
  stage("migrations applied to disposable database", true);

  server = spawn("npm", ["run", "start", "--", "-p", String(port)], {
    env: {
      ...process.env,
      NODE_ENV: "production",
      DATABASE_URL: disposableUrl.toString(),
      APP_URL: `http://127.0.0.1:${port}`,
      NEXT_PUBLIC_APP_URL: `http://127.0.0.1:${port}`,
      COOKIE_SECURE: "false",
      CIRCLE_ENV: "sandbox",
      CIRCLE_API_KEY: "",
      CIRCLE_ENTITY_SECRET: "",
      CIRCLE_WALLET_SET_ID: "",
      CIRCLE_MINT_API_KEY: "",
      CIRCLE_WEBHOOK_ENDPOINT: "",
      CIRCLE_WALLETS_ENABLED: "false",
      CIRCLE_MINT_ENABLED: "false",
      CIRCLE_EXTERNAL_PROBES_ENABLED: "false",
      CIRCLE_ACTIVATION_ENABLED: "false",
      CIRCLE_READONLY_VERIFICATION_PASSED: "false",
      NOAH_ENV: "sandbox",
      NOAH_API_KEY: "",
      NOAH_SIGNING_PRIVATE_KEY: "",
      NOAH_WEBHOOK_PUBLIC_KEY: "",
      NOAH_SETTLEMENT_ADDRESS: "",
      NOAH_BASE_URL: "",
      DAMFI_INTERNAL_EMAILS: "integrity@damfi.test",
      DAMFI_ADMIN_EMAILS: "integrity@damfi.test",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let serverOutput = "";
  server.stdout.on("data", (chunk) => {
    serverOutput += chunk.toString();
  });
  server.stderr.on("data", (chunk) => {
    serverOutput += chunk.toString();
  });

  if (!(await waitForHealth())) {
    throw new Error(`temporary app did not become healthy on port ${port}: ${serverOutput.slice(-1200)}`);
  }
  stage("temporary app started against disposable database", true);

  const api = await request.newContext({ baseURL: `http://127.0.0.1:${port}` });
  const anon = await request.newContext({ baseURL: `http://127.0.0.1:${port}` });
  const marker = `integrity-${Date.now()}`;
  const password = "Password123!";
  const emailA = `${marker}-a@damfi.test`;
  const emailB = `${marker}-b@damfi.test`;

  try {
    const signupA = await anon.post("/api/auth/signup", {
      data: { fullName: "Integrity A", email: emailA, password, country: "US" },
      headers: { Origin: `http://127.0.0.1:${port}` },
    });
    stage("isolated signup succeeds", signupA.status() === 200, `HTTP ${signupA.status()}`);
    const loginA = await anon.post("/api/auth/login", {
      data: { email: emailA, password },
      headers: { Origin: `http://127.0.0.1:${port}` },
    });
    stage("isolated login succeeds", loginA.status() === 200, `HTTP ${loginA.status()}`);
    const stateA = await anon.storageState();

    const apiA = await request.newContext({ baseURL: `http://127.0.0.1:${port}`, storageState: stateA });

    const fresh = await apiA.get("/api/wallet");
    const freshBody = await fresh.json();
    const freshTotal = Object.values(freshBody.balances ?? {}).reduce((sum, value) => sum + Number(value), 0);
    stage("new account starts at zero", freshTotal === 0, `total ${freshTotal}`);
    stage("new account has no receiving accounts", (freshBody.accounts ?? []).length === 0);

    const gated = await apiA.post("/api/circle/wallet", {
      data: { network: "Base" },
      headers: { Origin: `http://127.0.0.1:${port}` },
    });
    stage("Circle wallet creation stays unavailable without verification", gated.status() === 503, `HTTP ${gated.status()}`);

    const webhook = await anon.post("/api/webhooks/circle", { data: { version: 2 } });
    stage("unsigned webhook is not processed", [401, 503].includes(webhook.status()), `HTTP ${webhook.status()}`);

    const signupB = await anon.post("/api/auth/signup", {
      data: { fullName: "Integrity B", email: emailB, password, country: "US" },
      headers: { Origin: `http://127.0.0.1:${port}` },
    });
    stage("second isolated signup succeeds", signupB.status() === 200, `HTTP ${signupB.status()}`);
    const userB = await testDb.query(`select id, tag from users where email = $1`, [emailB]);
    const userA = await testDb.query(`select id, tag from users where email = $1`, [emailA]);
    if (!userA.rows[0] || !userB.rows[0]) throw new Error("isolated test users could not be read");

    const overdraft = await apiA.post("/api/transfers/internal", {
      data: { to: `@${userB.rows[0].tag}`, asset: "USD", amount: 100, note: marker },
      headers: { Origin: `http://127.0.0.1:${port}`, "Idempotency-Key": `${marker}-overdraft` },
    });
    stage("overdraft is refused", overdraft.status() === 400, `HTTP ${overdraft.status()}`);

    await testDb.query(
      `insert into balances (user_id, asset, amount) values ($1, 'USD', 10)
       on conflict (user_id, asset) do update set amount = 10`,
      [userA.rows[0].id],
    );

    const transfer = await apiA.post("/api/transfers/internal", {
      data: { to: `@${userB.rows[0].tag}`, asset: "USD", amount: 1.25, note: marker },
      headers: { Origin: `http://127.0.0.1:${port}`, "Idempotency-Key": `${marker}-transfer` },
    });
    stage("internal transfer succeeds", transfer.status() === 200, `HTTP ${transfer.status()}`);

    const balances = await testDb.query(
      `select user_id, amount from balances where user_id = any($1::uuid[]) order by user_id`,
      [[userA.rows[0].id, userB.rows[0].id]],
    );
    const balanceA = Number(balances.rows.find((row) => row.user_id === userA.rows[0].id)?.amount ?? 0);
    const balanceB = Number(balances.rows.find((row) => row.user_id === userB.rows[0].id)?.amount ?? 0);
    stage("sender is debited", balanceA === 8.75, `USD ${balanceA}`);
    stage("recipient is credited", balanceB === 1.25, `USD ${balanceB}`);

    const unbalanced = await testDb.query(
      `select j.id from journals j join journal_entries e on e.journal_id = j.id
       group by j.id having sum(e.debit) <> sum(e.credit)`,
    );
    stage("all journals balance", unbalanced.rowCount === 0, `${unbalanced.rowCount} unbalanced`);

    const linked = await testDb.query(
      `select count(*)::int as n from transactions t
       where t.meta->>'note' = $1 and t.meta->>'journalId' is null`,
      [marker],
    );
    stage("transfer transactions link to journals", linked.rows[0].n === 0, `${linked.rows[0].n} unlinked`);

    await apiA.dispose();
  } finally {
    await api.dispose();
    await anon.dispose();
  }
} catch (error) {
  console.error(`FAIL  safe integrity run — ${error instanceof Error ? error.message : "unknown error"}`);
  failed += 1;
} finally {
  await stopServer();
  await testDb.end().catch(() => {});
  if (created) {
    try {
      await admin.query(`drop database if exists "${databaseName}" with (force)`);
      console.log(`PASS  disposable database dropped — ${databaseName}`);
    } catch (error) {
      console.error(`FAIL  could not drop ${databaseName}: ${error instanceof Error ? error.message : "unknown error"}`);
      failed += 1;
    }
  }
  await admin.end().catch(() => {});
}

process.exitCode = failed ? 1 : 0;
console.log(failed ? `${failed} integrity check(s) failed` : "Safe integrity checks passed");
