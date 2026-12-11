/**
 * Sandbox-only controlled funding for P2P testing.
 *
 * Authorized by the operator for the designated test customer exactly once:
 * USD 8,750.35, recorded as INTERNAL_SANDBOX_TEST_FUNDING.
 *
 * Safety:
 * - refuses unless NOAH_ENV=sandbox;
 * - refuses unless DAMFI_ALLOW_SANDBOX_FUNDING=true;
 * - refuses when NODE_ENV=production;
 * - requires --confirm;
 * - uses a deterministic idempotency key and a unique DB constraint, so a
 *   repeated invocation returns the original funding and cannot credit twice;
 * - never calls Noah and never represents the credit as a provider deposit.
 *
 * Usage:
 *   DAMFI_ALLOW_SANDBOX_FUNDING=true npm run sandbox:fund -- --confirm
 */
import dotenv from "dotenv";
import pg from "pg";

dotenv.config({ quiet: true });

const EMAIL = "tester@damfi.test";
const AMOUNT = 8750.35;
const IDEMPOTENCY_KEY = "sandbox-funding:tester@damfi.test:usd:8750.35:v1";
const SOURCE = "INTERNAL_SANDBOX_TEST_FUNDING";

function refuse(message) {
  console.error("REFUSED:", message);
  process.exit(1);
}

if (!process.argv.includes("--confirm")) {
  console.log("DRY RUN — no ledger entry written.");
  console.log("Target:", EMAIL, "USD", AMOUNT.toFixed(2));
  console.log("Re-run with --confirm to post the authorized sandbox funding.");
  process.exit(0);
}
if ((process.env.NOAH_ENV || "").toLowerCase() !== "sandbox") refuse("NOAH_ENV must be sandbox");
if (process.env.NODE_ENV === "production") refuse("this script refuses NODE_ENV=production");
if (process.env.DAMFI_ALLOW_SANDBOX_FUNDING !== "true") refuse("DAMFI_ALLOW_SANDBOX_FUNDING=true is required");
if (!process.env.DATABASE_URL) refuse("DATABASE_URL is required");

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();

try {
  const { rows: users } = await db.query("select id, full_name, email, tag, kyc_status from users where email = $1", [EMAIL]);
  if (users.length !== 1) throw new Error("designated test customer not found exactly once");
  const user = users[0];

  const existing = await db.query(
    "select id, amount, idempotency_key, created_at from transactions where idempotency_key = $1",
    [IDEMPOTENCY_KEY],
  );
  if (existing.rows.length) {
    const row = existing.rows[0];
    const balance = await db.query("select amount from balances where user_id = $1 and asset = 'USD'", [user.id]);
    console.log("IDEMPOTENT — funding already exists; no second credit posted.");
    console.log(JSON.stringify({ transactionId: row.id, amount: Number(row.amount), balance: Number(balance.rows[0]?.amount ?? 0) }));
    process.exit(0);
  }

  await db.query("begin");
  try {
    await db.query(
      "insert into balances (user_id, asset, amount) values ($1, 'USD', $2) on conflict (user_id, asset) do update set amount = balances.amount + excluded.amount",
      [user.id, AMOUNT.toFixed(8)],
    );
    const inserted = await db.query(
      `insert into transactions (user_id, kind, asset, amount, fee, status, title, counterparty, idempotency_key, meta)
       values ($1, 'funding', 'USD', $2, '0', 'completed', $3, null, $4, $5)
       returning id, created_at`,
      [
        user.id,
        AMOUNT.toFixed(8),
        "Sandbox test funding",
        IDEMPOTENCY_KEY,
        JSON.stringify({
          source: SOURCE,
          reason: "Authorized sandbox funding for DamFi-to-DamFi P2P testing",
          operator: process.env.DAMFI_OPERATOR || "local-operator",
          environment: "sandbox",
          testOnly: true,
          idempotencyKey: IDEMPOTENCY_KEY,
        }),
      ],
    );
    const sourceAccount = await db.query(
      "insert into ledger_accounts (code,name,type,currency,is_system) values ('system:sandbox-funding:USD','Sandbox test funding source','equity','USD',true) on conflict (code) do nothing returning id",
    );
    const sourceId = sourceAccount.rows[0]?.id ?? (await db.query("select id from ledger_accounts where code='system:sandbox-funding:USD'")).rows[0].id;
    const customerCode = "customer:" + user.id + ":USD:available";
    const customerAccount = await db.query(
      "insert into ledger_accounts (code,name,type,currency,owner_user_id) values ($1,$2,'liability','USD',$3) on conflict (code) do nothing returning id",
      [customerCode, "Customer " + user.email + " USD available balance", user.id],
    );
    const customerId = customerAccount.rows[0]?.id ?? (await db.query("select id from ledger_accounts where code=$1", [customerCode])).rows[0].id;
    const journal = await db.query(
      "insert into journals (reference,kind,description,idempotency_key,metadata) values ($1,'sandbox_funding','Authorized sandbox test funding',$2,$3) returning id",
      ["sandbox-funding:" + inserted.rows[0].id, "journal:" + IDEMPOTENCY_KEY, JSON.stringify({ source: SOURCE, transactionId: inserted.rows[0].id, testOnly: true })],
    );
    await db.query(
      "insert into journal_entries (journal_id,account_id,currency,debit,credit) values ($1,$2,'USD',$3,0), ($1,$4,'USD',0,$3)",
      [journal.rows[0].id, sourceId, AMOUNT.toFixed(8), customerId],
    );
    await db.query("update transactions set meta = jsonb_set(meta, '{journalId}', to_jsonb($1::text)) where id=$2", [journal.rows[0].id, inserted.rows[0].id]);
    await db.query("commit");
    const balance = await db.query("select amount from balances where user_id = $1 and asset = 'USD'", [user.id]);
    console.log("POSTED — sandbox test funding written to the immutable ledger.");
    console.log(JSON.stringify({
      transactionId: inserted.rows[0].id,
      customer: { id: user.id, tag: user.tag, email: user.email },
      amount: AMOUNT,
      asset: "USD",
      source: SOURCE,
      idempotencyKey: IDEMPOTENCY_KEY,
      balance: Number(balance.rows[0]?.amount ?? 0),
      created_at: inserted.rows[0].created_at,
    }));
  } catch (error) {
    await db.query("rollback");
    throw error;
  }
} finally {
  await db.end();
}
