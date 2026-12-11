import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const TEST_URL = process.env.TEST_DATABASE_URL;
const describeDb = TEST_URL ? describe : describe.skip;

describeDb("Noah fiat webhook (isolated database)", () => {
  let pool: import("pg").Pool;
  let userId: string;
  let POST: typeof import("@/app/api/webhooks/noah/route").POST;
  let resetNoahConfigForTests: typeof import("@/lib/noah/config").resetNoahConfigForTests;
  const { privateKey, publicKey } = crypto.generateKeyPairSync("ec", { namedCurve: "secp384r1" });
  const publicPem = publicKey.export({ type: "spki", format: "pem" }).toString();

  const sign = (body: string) => {
    const signer = crypto.createSign("SHA384");
    signer.update(body);
    return signer.sign(privateKey).toString("base64");
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = TEST_URL;
    process.env.NOAH_ENV = "sandbox";
    process.env.NOAH_WEBHOOK_PUBLIC_KEY = publicPem;
    const dbmod = await import("@/db");
    pool = dbmod.pool;
    resetNoahConfigForTests = (await import("@/lib/noah/config")).resetNoahConfigForTests;
    resetNoahConfigForTests();
    POST = (await import("@/app/api/webhooks/noah/route")).POST;

    const user = await pool.query(
      `insert into users (email, password_hash, full_name, tag, country, kyc_status)
       values ('noah-webhook@damfi.test', 'x:y', 'Noah Webhook', 'noahwebhook', 'US', 'verified')
       on conflict (email) do update set kyc_status = 'verified' returning id`,
    );
    userId = user.rows[0].id;
  });

  async function deliver(data: Record<string, unknown>) {
    const raw = JSON.stringify({ EventType: "FiatDeposit", EventVersion: 1, Data: data });
    return POST(
      new Request("http://localhost/api/webhooks/noah", {
        method: "POST",
        headers: { "content-type": "application/json", "webhook-signature": sign(raw) },
        body: raw,
      }),
    );
  }

  afterAll(async () => {
    await pool.query("delete from transactions where user_id = $1", [userId]);
    await pool.query("delete from balances where user_id = $1", [userId]);
    resetNoahConfigForTests?.();
    await pool.end();
  });

  it("credits a settled fiat deposit exactly once and tags Noah provenance", async () => {
    const reference = `noah-test-${crypto.randomUUID()}`;
    const data = {
      ID: reference,
      CustomerID: userId,
      FiatCurrency: "USD",
      FiatAmount: "12.34",
      Status: "Settled",
      PaymentMethodType: "BankAch",
      Reference: "invoice-1",
    };
    const first = await deliver(data);
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ ok: true, duplicate: false });

    const tx = await pool.query("select provider, noah_ref, status from transactions where user_id = $1 and noah_ref = $2", [userId, reference]);
    expect(tx.rows[0]).toMatchObject({ provider: "noah", noah_ref: reference, status: "completed" });
    const balance = await pool.query("select amount from balances where user_id = $1 and asset = 'USD'", [userId]);
    expect(Number(balance.rows[0].amount)).toBe(12.34);

    const second = await deliver(data);
    expect(await second.json()).toMatchObject({ ok: true, duplicate: true });
    const after = await pool.query("select amount from balances where user_id = $1 and asset = 'USD'", [userId]);
    expect(Number(after.rows[0].amount)).toBe(12.34);
  });

  it("resolves Noah's own customer reference through users.noah_customer_id", async () => {
    const reference = `noah-ref-${crypto.randomUUID()}`;
    await pool.query("update users set noah_customer_id = 'noah-customer-1' where id = $1", [userId]);
    const response = await deliver({
      ID: reference,
      CustomerID: "noah-customer-1",
      FiatCurrency: "USD",
      FiatAmount: "3.00",
      Status: "Settled",
      PaymentMethodType: "BankAch",
    });
    expect(response.status).toBe(200);
    const tx = await pool.query("select provider, status from transactions where user_id = $1 and noah_ref = $2", [userId, reference]);
    expect(tx.rows[0]).toMatchObject({ provider: "noah", status: "completed" });
    const balance = await pool.query("select amount from balances where user_id = $1 and asset = 'USD'", [userId]);
    expect(Number(balance.rows[0].amount)).toBeGreaterThan(0);
  });

  it("records a failed fiat deposit without crediting", async () => {
    const reference = `noah-failed-${crypto.randomUUID()}`;
    const before = await pool.query("select coalesce(amount, 0)::text as amount from balances where user_id = $1 and asset = 'USD'", [userId]);
    const response = await deliver({
      ID: reference,
      CustomerID: userId,
      FiatCurrency: "USD",
      FiatAmount: "5.00",
      Status: "Failed",
      PaymentMethodType: "BankAch",
    });
    expect(response.status).toBe(200);
    const tx = await pool.query("select status from transactions where user_id = $1 and noah_ref = $2", [userId, reference]);
    expect(tx.rows[0].status).toBe("failed");
    const after = await pool.query("select coalesce(amount, 0)::text as amount from balances where user_id = $1 and asset = 'USD'", [userId]);
    expect(after.rows[0].amount).toBe(before.rows[0].amount);
  });
});
