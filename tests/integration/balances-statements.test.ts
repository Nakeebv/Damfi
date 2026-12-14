import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const TEST_URL = process.env.TEST_DATABASE_URL;
const describeDb = TEST_URL ? describe : describe.skip;

describeDb("ledger balances and account statements (isolated database)", () => {
  let pool: import("pg").Pool;
  let userId: string;
  let otherId: string;
  let availableAccount: string;
  let reservedAccount: string;
  let systemAccount: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = TEST_URL;
    const { pool: dbPool } = await import("@/db");
    pool = dbPool;
    const user = await pool.query(`insert into users (email,password_hash,full_name,tag,country,kyc_status) values ($1,'x:y','Statement Tester','statementtester','US','verified') on conflict (email) do update set full_name='Statement Tester' returning id`, [`statement-${crypto.randomUUID()}@damfi.test`]);
    userId = user.rows[0].id;
    const other = await pool.query(`insert into users (email,password_hash,full_name,tag,country,kyc_status) values ($1,'x:y','Other Tester','otherstatement','US','verified') on conflict (email) do update set full_name='Other Tester' returning id`, [`statement-other-${crypto.randomUUID()}@damfi.test`]);
    otherId = other.rows[0].id;

    const accounts = await pool.query(
      `insert into ledger_accounts (code,name,type,currency,owner_user_id)
       values ($1,'Available','liability','USD',$3), ($2,'Reserved','liability','USD',$3), ($4,'Test system','asset','USD',null)
       returning id,code`,
      [`customer:${userId}:USD:available`, `customer:${userId}:USD:reserved`, userId, `system:test-balance:USD`],
    );
    availableAccount = accounts.rows.find((r) => r.code.endsWith(":available")).id;
    reservedAccount = accounts.rows.find((r) => r.code.endsWith(":reserved")).id;
    systemAccount = accounts.rows.find((r) => r.code.startsWith("system:")).id;

    // Opening 100 before period; period credit 50, debit 20; reserved 25.
    const before = new Date("2026-01-01T00:00:00Z");
    const inside = new Date("2026-02-10T12:00:00Z");
    const inside2 = new Date("2026-02-11T12:00:00Z");
    async function post(reference: string, postedAt: Date, entries: { account: string; debit: string; credit: string }[]) {
      const journal = await pool.query(`insert into journals (reference,kind,description,posted_at,created_at) values ($1,'test','Ledger test journal',$2,$2) returning id`, [reference, postedAt]);
      const params: unknown[] = [];
      const values = entries.map((entry, index) => {
        const base = index * 4;
        params.push(journal.rows[0].id, entry.account, entry.debit, entry.credit);
        return `($${base + 1},$${base + 2},'USD',$${base + 3},$${base + 4})`;
      });
      await pool.query(`insert into journal_entries (journal_id,account_id,currency,debit,credit) values ${values.join(",")}`, params);
    }
    await post(`opening:${userId}`, before, [{ account: availableAccount, debit: "0", credit: "100" }, { account: systemAccount, debit: "100", credit: "0" }]);
    await post(`credit:${userId}`, inside, [{ account: availableAccount, debit: "0", credit: "50" }, { account: systemAccount, debit: "50", credit: "0" }]);
    await post(`debit:${userId}`, inside2, [{ account: availableAccount, debit: "20", credit: "0" }, { account: systemAccount, debit: "0", credit: "20" }]);
    await post(`reserved:${userId}`, inside2, [{ account: reservedAccount, debit: "0", credit: "25" }, { account: systemAccount, debit: "25", credit: "0" }]);
  });

  afterAll(async () => {
    await pool.query("delete from document_delivery_events where user_id = any($1)", [[userId, otherId]]);
    await pool.query("delete from document_generation_events where user_id = any($1)", [[userId, otherId]]);
    await pool.query("delete from financial_documents where user_id = any($1)", [[userId, otherId]]);
    await pool.query("delete from account_statements where user_id = any($1)", [[userId, otherId]]);
    await pool.query("delete from journal_entries where journal_id in (select id from journals where reference like $1)", [`%:${userId}`]);
    await pool.query("delete from journals where reference like $1", [`%:${userId}`]);
    await pool.query("delete from ledger_accounts where owner_user_id = $1", [userId]);
    await pool.query("delete from ledger_accounts where code = 'system:test-balance:USD'");
    await pool.query("delete from users where id = any($1)", [[userId, otherId]]);
    await pool.end();
  });

  it("returns one ledger snapshot with available, reserved and ledger totals", async () => {
    const { getCustomerBalanceSnapshot } = await import("@/lib/customer-balances");
    const snapshot = await getCustomerBalanceSnapshot(userId, { USD: 1, EUR: 1, USDC: 1, BTC: 1, ETH: 1 });
    expect(snapshot.available.USD).toBe(130);
    expect(snapshot.reserved.USD).toBe(25);
    expect(snapshot.ledger.USD).toBe(155);
    expect(snapshot.totalUsd).toBe(155);
    expect(snapshot.source).toBe("ledger");
  });

  it("generates a statement whose opening, credits, debits and closing reconcile", async () => {
    const { createStatement, getStatement, getStatementCurrencies, paginateStatementRows } = await import("@/lib/statements");
    expect(await getStatementCurrencies(userId)).toContain("USD");
    const statement = await createStatement({ userId, currency: "USD", start: new Date("2026-02-01T00:00:00Z"), endExclusive: new Date("2026-03-01T00:00:00Z") });
    expect(statement.openingBalance).toBe("100.00000000");
    expect(statement.totalCredits).toBe("50.00000000");
    expect(statement.totalDebits).toBe("20.00000000");
    expect(statement.closingBalance).toBe("130.00000000");
    expect(statement.transactionCount).toBe(2);
    expect(statement.rows.map((row) => row.balance)).toEqual(["150", "130"]);
    const duplicate = await createStatement({ userId, currency: "USD", start: new Date("2026-02-01T00:00:00Z"), endExclusive: new Date("2026-03-01T00:00:00Z") });
    expect(duplicate.id).toBe(statement.id);
    expect(paginateStatementRows(Array.from({ length: 45 }, (_, i) => ({ ...statement.rows[0], reference: `R${i}` }))).length).toBe(3);
    const { issueStatementPdf } = await import("@/lib/documents/service");
    await issueStatementPdf(statement.id);
    expect(await getStatement(userId, statement.id)).not.toBeNull();
    expect(await getStatement(otherId, statement.id)).toBeNull();
    const { supersedeStatement } = await import("@/lib/documents/service");
    const replacement = await supersedeStatement("admin@damfi.test", statement.id, "Integration test replacement");
    expect(replacement.replacement.id).not.toBe(statement.id);
    const old = await pool.query("select status,superseded_by,supersession_reason from account_statements where id=$1", [statement.id]);
    expect(old.rows[0].status).toBe("superseded");
    expect(old.rows[0].superseded_by).toBe(replacement.replacement.id);
    expect(old.rows[0].supersession_reason).toBe("Integration test replacement");
  });
});
