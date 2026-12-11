/**
 * Focused ledger lifecycle test for payout reservation transitions.
 * Runs inside a transaction that is always rolled back; no customer balance or
 * history is changed. This is not provider-execution evidence.
 */
import dotenv from "dotenv";
import pg from "pg";

dotenv.config({ quiet: true });
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
let failed = 0;
const check = (name, ok, detail = "") => {
  console.log((ok ? "PASS" : "FAIL") + "  " + name + (detail ? " — " + detail : ""));
  if (!ok) failed++;
};

async function account(code, name, type, owner = null) {
  const ins = await db.query(
    "insert into ledger_accounts (code,name,type,currency,owner_user_id,is_system) values ($1,$2,$3,'USD',$4,$5) on conflict (code) do nothing returning id",
    [code, name, type, owner, owner ? false : true],
  );
  if (ins.rows[0]) return ins.rows[0].id;
  return (await db.query("select id from ledger_accounts where code=$1", [code])).rows[0].id;
}

async function journal(reference, entries) {
  const j = await db.query("insert into journals (reference,kind,description) values ($1,'lifecycle_test','rolled back') returning id", [reference]);
  for (const e of entries) {
    await db.query("insert into journal_entries (journal_id,account_id,currency,debit,credit) values ($1,$2,'USD',$3,$4)", [j.rows[0].id, e.account, e.debit ?? 0, e.credit ?? 0]);
  }
  const sums = await db.query("select sum(debit) d, sum(credit) c from journal_entries where journal_id=$1", [j.rows[0].id]);
  check(reference + " balances", Number(sums.rows[0].d) === Number(sums.rows[0].c), sums.rows[0].d + "=" + sums.rows[0].c);
}

try {
  const user = (await db.query("select id from users where email='tester@damfi.test'")).rows[0];
  const available = await account("customer:" + user.id + ":USD:available", "test available", "liability", user.id);
  const reserved = await account("customer:" + user.id + ":USD:reserved", "test reserved", "liability", user.id);
  const clearing = await account("system:provider-clearing:USD", "Provider clearing (USD)", "asset");

  await db.query("begin");
  try {
    // Reserve $2, settle $1 and release $1.
    await journal("test:lifecycle:reserve1", [{ account: available, debit: 1 }, { account: reserved, credit: 1 }]);
    await journal("test:lifecycle:settle", [{ account: reserved, debit: 1 }, { account: clearing, credit: 1 }]);
    await journal("test:lifecycle:reserve2", [{ account: available, debit: 1 }, { account: reserved, credit: 1 }]);
    await journal("test:lifecycle:release", [{ account: reserved, debit: 1 }, { account: available, credit: 1 }]);

    const net = await db.query(
      "select la.code, sum(je.credit-je.debit) bal from journal_entries je join ledger_accounts la on la.id=je.account_id where je.journal_id in (select id from journals where reference like 'test:lifecycle:%') group by la.code",
    );
    const map = Object.fromEntries(net.rows.map((r) => [r.code, Number(r.bal)]));
    check("settled reserve remains a provider claim", map["system:provider-clearing:USD"] === 1, String(map["system:provider-clearing:USD"]));
    check("released reserve returns to zero", map["customer:" + user.id + ":USD:reserved"] === 0, String(map["customer:" + user.id + ":USD:reserved"]));
    check("net customer debit equals settled amount", map["customer:" + user.id + ":USD:available"] === -1, String(map["customer:" + user.id + ":USD:available"]));
  } finally {
    await db.query("rollback");
  }
  const leftover = await db.query("select count(*)::int n from journals where reference like 'test:lifecycle:%'");
  check("lifecycle test left no journal residue", leftover.rows[0].n === 0, String(leftover.rows[0].n));
} finally {
  await db.end();
}
if (failed) process.exitCode = 1;
