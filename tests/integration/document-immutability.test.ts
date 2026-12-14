import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const TEST_URL = process.env.TEST_DATABASE_URL;
const describeDb = TEST_URL ? describe : describe.skip;

describeDb("immutable receipt and statement idempotency", () => {
  let pool: import("pg").Pool;
  let userId: string;
  let txId: string;
  beforeAll(async () => {
    process.env.DATABASE_URL = TEST_URL;
    const { pool: dbPool } = await import("@/db");
    pool = dbPool;
    const user = await pool.query(`insert into users (email,password_hash,full_name,tag,country,kyc_status) values ($1,'x:y','Document Tester','doctester','US','verified') returning id`, [`docs-${crypto.randomUUID()}@damfi.test`]);
    userId = user.rows[0].id;
    const tx = await pool.query(`insert into transactions (user_id,kind,asset,amount,fee,status,title,counterparty,meta) values ($1,'send','USD','-0.50','0','completed','Sent to @doctarget','Doc Target','{}') returning id`, [userId]);
    txId = tx.rows[0].id;
  });
  afterAll(async () => {
    await pool.query("delete from document_delivery_events where user_id=$1", [userId]);
    await pool.query("delete from document_generation_events where user_id=$1", [userId]);
    await pool.query("delete from financial_documents where user_id=$1", [userId]);
    await pool.query("delete from transactions where user_id=$1", [userId]);
    await pool.query("delete from users where id=$1", [userId]);
    await pool.end();
  });

  it("returns the same issued receipt on repeated downloads and versions a replacement", async () => {
    const { getReceiptPdf, reissueReceipt } = await import("@/lib/documents/receipt-service");
    const first = await getReceiptPdf(userId, txId);
    const second = await getReceiptPdf(userId, txId);
    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect(crypto.createHash("sha256").update(first!.bytes).digest("hex")).toBe(crypto.createHash("sha256").update(second!.bytes).digest("hex"));
    const replacement = await reissueReceipt("admin@damfi.test", userId, txId, "Test replacement reason");
    expect(replacement.document.version).toBe(2);
    const versions = await pool.query("select id,version,status,previous_document_id from financial_documents where user_id=$1 and transaction_id=$2 and document_type='receipt' order by version", [userId, txId]);
    expect(versions.rows.map((row) => row.status)).toEqual(["superseded", "issued"]);
    expect(versions.rows[1].previous_document_id).toBe(versions.rows[0].id);
    const third = await getReceiptPdf(userId, txId);
    expect(crypto.createHash("sha256").update(third!.bytes).digest("hex")).toBe(replacement.document.sha256);
  });
});
