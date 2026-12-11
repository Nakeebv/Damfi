/**
 * Double-entry ledger invariants. Read-only except for a rolled-back attempt to
 * post an intentionally unbalanced journal, which must be rejected by the DB.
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

try {
  const counts = (await db.query("select (select count(*) from journals) journals, (select count(*) from journal_entries) entries")).rows[0];
  check("journals exist", Number(counts.journals) > 0, String(counts.journals));
  check("entries exist", Number(counts.entries) > 0, String(counts.entries));

  const unbalanced = await db.query(
    "select j.id, e.currency, sum(e.debit) debits, sum(e.credit) credits from journals j join journal_entries e on e.journal_id=j.id group by j.id,e.currency having sum(e.debit) <> sum(e.credit)",
  );
  check("every journal balances per currency", unbalanced.rows.length === 0, unbalanced.rows.length + " unbalanced");

  const liab = await db.query(
    "select la.owner_user_id user_id, la.currency asset, sum(je.credit-je.debit) journal_balance from journal_entries je join ledger_accounts la on la.id=je.account_id where la.type='liability' group by la.owner_user_id,la.currency",
  );
  const projected = await db.query("select user_id, asset, amount from balances where amount <> 0");
  const journalMap = new Map(liab.rows.map(r => [r.user_id + ":" + r.asset, Number(r.journal_balance)]));
  let mismatch = 0;
  for (const p of projected.rows) {
    if ((journalMap.get(p.user_id + ":" + p.asset) ?? 0) !== Number(p.amount)) mismatch++;
  }
  check("customer liability journals equal balances projection", mismatch === 0, mismatch + " mismatches");

  const tx = await db.query("select id, kind, meta from transactions where kind in ('funding','send','receive')");
  const unlinked = tx.rows.filter(t => !t.meta || !t.meta.journalId);
  check("all historical financial transactions link to a journal", unlinked.length === 0, unlinked.length + " unlinked");

  const negative = await db.query("select user_id,asset,amount from balances where amount < 0");
  check("no negative available balances", negative.rows.length === 0, negative.rows.length + " negative");

  const zero = await db.query("select count(*)::int n from journals j left join journal_entries e on e.journal_id=j.id group by j.id having count(e.id)=0");
  check("no empty journals", Number(zero.rows[0]?.n ?? 0) === 0);

  // Unbalanced posting must be rejected by the deferred constraint trigger.
  const acc = await db.query("select id from ledger_accounts where type='liability' limit 1");
  await db.query("begin");
  let rejected = false;
  try {
    const j = await db.query("insert into journals (reference,kind,description) values ('verify:unbalanced','test','must fail') returning id");
    await db.query("insert into journal_entries (journal_id,account_id,currency,debit,credit) values ($1,$2,'USD',1,0)", [j.rows[0].id, acc.rows[0].id]);
    await db.query("insert into journal_entries (journal_id,account_id,currency,debit,credit) values ($1,$2,'USD',0,0.99)", [j.rows[0].id, acc.rows[0].id]);
    await db.query("commit");
  } catch {
    rejected = true;
    await db.query("rollback");
  }
  const leftover = await db.query("select id from journals where reference='verify:unbalanced'");
  check("unbalanced journal is rejected by the database", rejected && leftover.rows.length === 0);
} finally {
  await db.end();
}

if (failed) process.exitCode = 1;
