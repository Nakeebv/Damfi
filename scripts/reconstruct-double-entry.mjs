/**
 * Reconstruct double-entry journals for the existing DamFi transaction history.
 *
 * This does not invent opening balances. It replays the existing immutable
 * transaction rows:
 *   - sandbox funding: debit sandbox funding source, credit customer liability
 *   - P2P send/receive pairs: debit sender liability, credit recipient liability
 *
 * Journal references are deterministic and unique, so the script is idempotent.
 */
import dotenv from "dotenv";
import pg from "pg";

dotenv.config({ quiet: true });

if (!process.argv.includes("--confirm")) {
  console.log("DRY RUN — no journal rows will be written. Re-run with --confirm.");
  process.exit(0);
}

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();

async function account(client, { code, name, type, currency, ownerUserId = null, isSystem = false }) {
  const inserted = await client.query(
    "insert into ledger_accounts (code,name,type,currency,owner_user_id,is_system) values ($1,$2,$3,$4,$5,$6) on conflict (code) do nothing returning id",
    [code, name, type, currency, ownerUserId, isSystem],
  );
  if (inserted.rows[0]) return inserted.rows[0].id;
  const row = await client.query("select id from ledger_accounts where code=$1", [code]);
  return row.rows[0].id;
}

async function post(client, { reference, kind, description, metadata, entries }) {
  const existing = await client.query("select id from journals where reference=$1", [reference]);
  if (existing.rows.length) return { id: existing.rows[0].id, duplicate: true };
  const totals = new Map();
  for (const e of entries) {
    const t = totals.get(e.currency) ?? { debit: 0, credit: 0 };
    t.debit += e.debit ?? 0;
    t.credit += e.credit ?? 0;
    totals.set(e.currency, t);
  }
  for (const [currency, t] of totals) {
    if (Math.abs(t.debit - t.credit) > 1e-8) throw new Error("unbalanced reconstruction " + reference + " " + currency);
  }
  const journal = await client.query(
    "insert into journals (reference,kind,description,metadata) values ($1,$2,$3,$4) returning id",
    [reference, kind, description, JSON.stringify(metadata)],
  );
  for (const e of entries) {
    await client.query(
      "insert into journal_entries (journal_id,account_id,currency,debit,credit) values ($1,$2,$3,$4,$5)",
      [journal.rows[0].id, e.accountId, e.currency, (e.debit ?? 0).toFixed(8), (e.credit ?? 0).toFixed(8)],
    );
  }
  return { id: journal.rows[0].id, duplicate: false };
}

try {
  const users = (await db.query("select id,email,tag from users order by email")).rows;
  const txs = (await db.query("select id,user_id,kind,asset,amount,status,meta from transactions order by created_at")).rows;
  const systemFunding = await account(db, {
    code: "system:sandbox-funding:USD",
    name: "Sandbox test funding source",
    type: "equity",
    currency: "USD",
    isSystem: true,
  });

  const customerAccounts = new Map();
  for (const user of users) {
    customerAccounts.set(user.id, await account(db, {
      code: "customer:" + user.id + ":USD:available",
      name: "Customer " + user.email + " USD available balance",
      type: "liability",
      currency: "USD",
      ownerUserId: user.id,
    }));
  }

  let created = 0;
  let skipped = 0;

  await db.query("begin");
  try {
    for (const tx of txs.filter(t => t.kind === "funding" && t.status === "completed")) {
      const result = await post(db, {
        reference: "migration:funding:" + tx.id,
        kind: "sandbox_funding",
        description: "Reconstructed sandbox test funding",
        metadata: { source: "INTERNAL_SANDBOX_TEST_FUNDING", transactionId: tx.id },
        entries: [
          { accountId: systemFunding, currency: "USD", debit: Number(tx.amount) },
          { accountId: customerAccounts.get(tx.user_id), currency: "USD", credit: Number(tx.amount) },
        ],
      });
      if (result.duplicate) skipped++; else created++;
      await db.query("update transactions set meta = jsonb_set(meta, '{journalId}', to_jsonb($1::text)) where id=$2", [result.id, tx.id]);
    }

    for (const send of txs.filter(t => t.kind === "send" && t.status === "completed")) {
      const receiver = txs.find(t => t.kind === "receive" && t.meta && t.meta.transferId === send.id);
      if (!receiver) throw new Error("No matching receive row for send " + send.id);
      const amount = Math.abs(Number(send.amount));
      const result = await post(db, {
        reference: "migration:p2p:" + send.id,
        kind: "internal_p2p",
        description: "Reconstructed DamFi-to-DamFi transfer",
        metadata: { sendTransactionId: send.id, receiveTransactionId: receiver.id },
        entries: [
          { accountId: customerAccounts.get(send.user_id), currency: "USD", debit: amount },
          { accountId: customerAccounts.get(receiver.user_id), currency: "USD", credit: amount },
        ],
      });
      if (result.duplicate) skipped++; else created++;
      await db.query("update transactions set meta = jsonb_set(meta, '{journalId}', to_jsonb($1::text)) where id=any($2::uuid[])", [result.id, [send.id, receiver.id]]);
    }
    await db.query("commit");
  } catch (error) {
    await db.query("rollback");
    throw error;
  }

  const journals = await db.query("select count(*)::int n from journals");
  const entries = await db.query("select count(*)::int n from journal_entries");
  const balances = await db.query(
    "select la.owner_user_id, sum(je.credit - je.debit) as balance from journal_entries je join ledger_accounts la on la.id=je.account_id where la.type='liability' group by la.owner_user_id",
  );
  const projected = await db.query("select user_id, amount from balances where asset='USD' order by user_id");
  console.log(JSON.stringify({
    createdJournals: created,
    skippedJournals: skipped,
    journals: journals.rows[0].n,
    entries: entries.rows[0].n,
    journalBalances: balances.rows.map(r => ({ userId: r.owner_user_id, balance: Number(r.balance) })),
    projectedBalances: projected.rows.map(r => ({ userId: r.user_id, balance: Number(r.amount) })),
  }, null, 2));
} finally {
  await db.end();
}
