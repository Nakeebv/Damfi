import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const TEST_URL = process.env.TEST_DATABASE_URL;
const describeDb = TEST_URL ? describe : describe.skip;

describeDb("Circle reconciliation discovery (isolated database)", () => {
  let pool: import("pg").Pool;
  let userId: string;
  let walletId: string;
  let address: string;
  const providerTxId = crypto.randomUUID();
  let setCircleFetchForTesting: typeof import("@/lib/circle/runtime").setCircleFetchForTesting;
  let runCircleReconciliation: typeof import("@/lib/circle/reconciliation").runCircleReconciliation;

  beforeAll(async () => {
    process.env.DATABASE_URL = TEST_URL;
    process.env.CIRCLE_ENV = "sandbox";
    process.env.CIRCLE_API_KEY = "TEST_API_KEY:key-id:secret";
    process.env.CIRCLE_ENTITY_SECRET = "c".repeat(64);
    process.env.CIRCLE_WALLETS_ENABLED = "true";
    process.env.CIRCLE_READONLY_VERIFICATION_PASSED = "true";
    const dbmod = await import("@/db");
    pool = dbmod.pool;
    const { resetCircleConfigForTests } = await import("@/lib/circle/config");
    resetCircleConfigForTests();
    const runtime = await import("@/lib/circle/runtime");
    setCircleFetchForTesting = runtime.setCircleFetchForTesting;
    runCircleReconciliation = (await import("@/lib/circle/reconciliation")).runCircleReconciliation;

    const user = await pool.query(
      `insert into users (email,password_hash,full_name,tag,country,kyc_status)
       values ('circle-reconcile@damfi.test','x:y','Reconcile Tester','reconciletester','US','verified')
       on conflict (email) do update set kyc_status='verified' returning id`,
    );
    userId = user.rows[0].id;
    await pool.query("delete from circle_transactions where user_id=$1", [userId]);
    await pool.query("delete from circle_wallets where user_id=$1", [userId]);
    await pool.query("delete from balances where user_id=$1", [userId]);
    const set = await pool.query(
      `insert into circle_wallet_sets (environment,circle_wallet_set_id,name)
       values ('sandbox',$1,'Reconcile set') on conflict (environment) do update set name=excluded.name
       returning id,circle_wallet_set_id`,
      [crypto.randomUUID()],
    );
    address = "0x1234567890AbcdEF1234567890aBcdef12345678";
    const wallet = await pool.query(
      `insert into circle_wallets (user_id,purpose,wallet_set_id,circle_wallet_id,circle_wallet_set_id,blockchain,address)
       values ($1,'customer',$2,$3,$4,'BASE-SEPOLIA',$5)
       on conflict (circle_wallet_id) do update set address=excluded.address
       returning id,circle_wallet_id`,
      [userId, set.rows[0].id, crypto.randomUUID(), set.rows[0].circle_wallet_set_id, address],
    );
    walletId = wallet.rows[0].circle_wallet_id;

    setCircleFetchForTesting(async (input) => {
      const url = String(input);
      if (url.includes("/v1/w3s/transactions")) {
        return Response.json({
          data: {
            transactions: [
              {
                id: providerTxId,
                state: "COMPLETE",
                blockchain: "BASE-SEPOLIA",
                transactionType: "INBOUND",
                walletId,
                tokenId: "bdf128b4-827b-5267-8f9e-243694989b5f",
                amounts: ["5"],
                destinationAddress: address,
                sourceAddress: "0x9999999999999999999999999999999999999999",
                txHash: "0xreconciliationdiscovery",
              },
            ],
          },
        });
      }
      if (url.includes("/balances")) {
        return Response.json({
          data: {
            tokenBalances: [
              { amount: "5.000000", token: { id: "bdf128b4-827b-5267-8f9e-243694989b5f", blockchain: "BASE-SEPOLIA", symbol: "USDC", decimals: 6 } },
            ],
          },
        });
      }
      return Response.json({ data: {} });
    });
  });

  afterAll(async () => {
    setCircleFetchForTesting(null);
    await pool.query("delete from circle_transactions where user_id=$1", [userId]);
    await pool.query("delete from transactions where user_id=$1", [userId]);
    await pool.query("delete from balances where user_id=$1", [userId]);
    await pool.query("delete from circle_wallets where user_id=$1", [userId]);
    await pool.end();
  });

  it("discovers a COMPLETE provider deposit without a webhook and credits once", async () => {
    const first = await runCircleReconciliation("test");
    expect(first.discoveredProviderTransactions).toBe(1);
    expect(first.creditedDeposits).toBe(1);
    const balance = await pool.query("select amount from balances where user_id=$1 and asset='USDC'", [userId]);
    expect(Number(balance.rows[0].amount)).toBe(5);
    const tx = await pool.query("select provider,circle_ref,status from transactions where user_id=$1 and provider='circle'", [userId]);
    expect(tx.rows[0]).toMatchObject({ provider: "circle", circle_ref: providerTxId, status: "completed" });
    const journal = await pool.query("select count(*)::int n from journals where reference=$1", [`circle:deposit:${providerTxId}`]);
    expect(journal.rows[0].n).toBe(1);

    const second = await runCircleReconciliation("test");
    expect(second.creditedDeposits).toBe(0);
    const after = await pool.query("select amount from balances where user_id=$1 and asset='USDC'", [userId]);
    expect(Number(after.rows[0].amount)).toBe(5);
    const journals = await pool.query("select count(*)::int n from journals where reference=$1", [`circle:deposit:${providerTxId}`]);
    expect(journals.rows[0].n).toBe(1);
  });
});
