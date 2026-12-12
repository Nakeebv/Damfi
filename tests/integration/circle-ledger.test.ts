import crypto from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const TEST_URL = process.env.TEST_DATABASE_URL;
const describeDb = TEST_URL ? describe : describe.skip;

describeDb("Circle ledger integration (isolated database)", () => {
  let pool: import("pg").Pool;
  let userId: string;
  let otherUserId: string;
  let circleWalletId: string;
  let dbWalletId: string;
  let applyInboundTransaction: typeof import("@/lib/circle/deposits").applyInboundTransaction;
  let createWithdrawalRequest: typeof import("@/lib/circle/withdrawals").createWithdrawalRequest;
  let getWithdrawalLiquidity: typeof import("@/lib/circle/withdrawals").getWithdrawalLiquidity;
  let quoteWithdrawal: typeof import("@/lib/circle/withdrawals").quoteWithdrawal;
  let approveWithdrawal: typeof import("@/lib/circle/withdrawals").approveWithdrawal;
  let executeWithdrawal: typeof import("@/lib/circle/withdrawals").executeWithdrawal;
  let applyWithdrawalProviderState: typeof import("@/lib/circle/withdrawals").applyWithdrawalProviderState;
  let getOwnedWallet: typeof import("@/lib/circle/wallets").getOwnedWallet;
  let resetCircleConfigForTests: typeof import("@/lib/circle/config").resetCircleConfigForTests;
  let setCircleFetchForTesting: typeof import("@/lib/circle/runtime").setCircleFetchForTesting;
  let setEntitySecretCiphertextProviderForTesting: typeof import("@/lib/circle/entity-secret").setEntitySecretCiphertextProviderForTesting;
  let requestCustomerWallet: typeof import("@/lib/circle/wallet-creation").requestCustomerWallet;

  const address = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
  const destination = "0x1234567890AbcdEF1234567890aBcdef12345678";
  const tokenId = "bdf128b4-827b-5267-8f9e-243694989b5f";
  let nextTransferState = "INITIATED";
  let failNextTransfer = false;
  let failNextWalletCreation = false;
  let nextProviderTx = crypto.randomUUID();
  let walletUsdcAmount = "1000.000000";
  let transferPosts = 0;

  beforeAll(async () => {
    process.env.DATABASE_URL = TEST_URL;
    process.env.CIRCLE_ENV = "sandbox";
    process.env.CIRCLE_API_KEY = "TEST_API_KEY:key-id:secret";
    process.env.CIRCLE_ENTITY_SECRET = "b".repeat(64);
    process.env.CIRCLE_WALLETS_ENABLED = "true";
    process.env.CIRCLE_WITHDRAWALS_ENABLED = "true";
    process.env.CIRCLE_READONLY_VERIFICATION_PASSED = "true";

    const dbmod = await import("@/db");
    pool = dbmod.pool;
    resetCircleConfigForTests = (await import("@/lib/circle/config")).resetCircleConfigForTests;
    setCircleFetchForTesting = (await import("@/lib/circle/runtime")).setCircleFetchForTesting;
    setEntitySecretCiphertextProviderForTesting = (await import("@/lib/circle/entity-secret")).setEntitySecretCiphertextProviderForTesting;
    setEntitySecretCiphertextProviderForTesting(async () => "integration-test-ciphertext");
    resetCircleConfigForTests();

    const { publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    const publicPem = publicKey.export({ type: "spki", format: "pem" }).toString();

    setCircleFetchForTesting(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.includes("/config/entity/publicKey")) {
        return Response.json({ data: { publicKey: publicPem } });
      }
      if (url.includes("/balances")) {
        return Response.json({
          data: {
            tokenBalances: [
              { amount: walletUsdcAmount, token: { id: tokenId, blockchain: "BASE-SEPOLIA", symbol: "USDC", decimals: 6 } },
            ],
          },
        });
      }
      if (url.endsWith("/v1/w3s/developer/wallets") && method === "POST") {
        const body = JSON.parse(String(init?.body ?? "{}"));
        if (failNextWalletCreation) {
          return Response.json({ code: 155101, message: "Wallet creation rejected" }, { status: 400 });
        }
        const blockchain = body.blockchains?.[0];
        return Response.json({
          data: {
            wallets: [
              {
                id: crypto.randomUUID(),
                address: "0x1111111111111111111111111111111111111111",
                blockchain,
                walletSetId: body.walletSetId,
                state: "LIVE",
                refId: body.metadata?.[0]?.refId,
              },
            ],
          },
        });
      }
      if (url.includes("/transactions/transfer") && method === "POST") {
        transferPosts += 1;
        if (failNextTransfer) {
          return Response.json({ code: 155104, message: "Insufficient token balance" }, { status: 400 });
        }
        return Response.json({ data: { id: nextProviderTx, state: nextTransferState } });
      }
      if (url.includes("/transactions/")) {
        return Response.json({
          data: {
            transaction: {
              id: nextProviderTx,
              state: "COMPLETE",
              blockchain: "BASE-SEPOLIA",
              transactionType: "OUTBOUND",
              walletId: circleWalletId,
              tokenId,
              amounts: ["10.000000"],
              destinationAddress: destination,
              txHash: "0xabc",
            },
          },
        });
      }
      return Response.json({ data: {} });
    });

    applyInboundTransaction = (await import("@/lib/circle/deposits")).applyInboundTransaction;
    const withdrawals = await import("@/lib/circle/withdrawals");
    createWithdrawalRequest = withdrawals.createWithdrawalRequest;
    getWithdrawalLiquidity = withdrawals.getWithdrawalLiquidity;
    quoteWithdrawal = withdrawals.quoteWithdrawal;
    approveWithdrawal = withdrawals.approveWithdrawal;
    executeWithdrawal = withdrawals.executeWithdrawal;
    applyWithdrawalProviderState = withdrawals.applyWithdrawalProviderState;
    getOwnedWallet = (await import("@/lib/circle/wallets")).getOwnedWallet;
    requestCustomerWallet = (await import("@/lib/circle/wallet-creation")).requestCustomerWallet;

    const user = await pool.query(
      `insert into users (email, password_hash, full_name, tag, country, kyc_status)
       values ('circle-test@damfi.test', 'x:y', 'Circle Tester', 'circletester', 'US', 'verified')
       on conflict (email) do update set kyc_status = 'verified' returning id`,
    );
    userId = user.rows[0].id;
    const other = await pool.query(
      `insert into users (email, password_hash, full_name, tag, country, kyc_status)
       values ('circle-other@damfi.test', 'x:y', 'Other Tester', 'othertester', 'US', 'verified')
       on conflict (email) do update set kyc_status = 'verified' returning id`,
    );
    otherUserId = other.rows[0].id;

    await pool.query(
      "truncate circle_webhook_events, circle_transactions, withdrawal_requests, circle_wallet_creation_requests, journal_entries, journals, ledger_accounts, transactions, balances, circle_wallets restart identity cascade",
    );
    const set = await pool.query(
      `insert into circle_wallet_sets (environment, circle_wallet_set_id, name)
       values ('sandbox', $1, 'Test set') on conflict (environment) do update set name = excluded.name returning id, circle_wallet_set_id`,
      [crypto.randomUUID()],
    );
    circleWalletId = crypto.randomUUID();
    const wallet = await pool.query(
      `insert into circle_wallets (user_id, purpose, wallet_set_id, circle_wallet_id, circle_wallet_set_id, blockchain, address)
       values ($1, 'customer', $2, $3, $4, 'BASE-SEPOLIA', $5)
       on conflict (circle_wallet_id) do update set address = excluded.address
       returning id`,
      [userId, set.rows[0].id, circleWalletId, set.rows[0].circle_wallet_set_id, address],
    );
    dbWalletId = wallet.rows[0].id;
  });

  beforeEach(async () => {
    nextTransferState = "INITIATED";
    failNextTransfer = false;
    failNextWalletCreation = false;
    nextProviderTx = crypto.randomUUID();
    walletUsdcAmount = "1000.000000";
    transferPosts = 0;
    await pool.query(
      "truncate circle_webhook_events, circle_transactions, withdrawal_requests, journal_entries, journals, ledger_accounts, transactions, balances restart identity cascade",
    );
    await pool.query(
      "delete from circle_wallet_creation_requests where user_id = $1 and blockchain = 'ETH-SEPOLIA'",
      [userId],
    );
    await pool.query("delete from circle_wallets where user_id = $1 and blockchain = 'ETH-SEPOLIA'", [userId]);
    await pool.query(
      "insert into balances (user_id, asset, amount) values ($1, 'USDC', 100) on conflict (user_id, asset) do update set amount = 100",
      [userId],
    );
  });

  afterAll(async () => {
    setEntitySecretCiphertextProviderForTesting(null);
    setCircleFetchForTesting(null);
    await pool.end();
  });

  it("creates a customer wallet once and records the attempt", async () => {
    const first = await requestCustomerWallet(userId, "Ethereum");
    expect(first.wallet.blockchain).toBe("ETH-SEPOLIA");
    expect(first.wallet.address).toMatch(/^0x[0-9a-f]{40}$/i);
    expect(first.attempt.status).toBe("succeeded");

    const second = await requestCustomerWallet(userId, "Ethereum");
    expect(second.wallet.circleWalletId).toBe(first.wallet.circleWalletId);

    const wallets = await pool.query("select count(*)::int as n from circle_wallets where user_id = $1 and blockchain = 'ETH-SEPOLIA'", [userId]);
    expect(wallets.rows[0].n).toBe(1);
    const attempts = await pool.query("select status, circle_wallet_id from circle_wallet_creation_requests where user_id = $1 and blockchain = 'ETH-SEPOLIA'", [userId]);
    expect(attempts.rows).toHaveLength(1);
    expect(attempts.rows[0].status).toBe("succeeded");
    expect(attempts.rows[0].circle_wallet_id).toBe(first.wallet.circleWalletId);
  });

  it("records a failed wallet creation without a wallet", async () => {
    failNextWalletCreation = true;
    await expect(requestCustomerWallet(userId, "Ethereum")).rejects.toThrow();
    const wallets = await pool.query("select count(*)::int as n from circle_wallets where user_id = $1 and blockchain = 'ETH-SEPOLIA'", [userId]);
    expect(wallets.rows[0].n).toBe(0);
    const attempts = await pool.query("select status, error_code from circle_wallet_creation_requests where user_id = $1 and blockchain = 'ETH-SEPOLIA'", [userId]);
    expect(attempts.rows).toHaveLength(1);
    expect(attempts.rows[0].status).toBe("failed");
    expect(attempts.rows[0].error_code).toBeTruthy();
  });

  it("refuses wallet creation when read-only verification has not passed", async () => {
    process.env.CIRCLE_READONLY_VERIFICATION_PASSED = "false";
    resetCircleConfigForTests();
    await expect(requestCustomerWallet(userId, "Ethereum")).rejects.toMatchObject({ code: "circle_wallet_verification_required" });
    process.env.CIRCLE_READONLY_VERIFICATION_PASSED = "true";
    resetCircleConfigForTests();
  });

  it("credits a COMPLETE inbound deposit exactly once", async () => {
    const provider = {
      id: nextProviderTx,
      state: "COMPLETE" as const,
      blockchain: "BASE-SEPOLIA",
      transactionType: "INBOUND" as const,
      walletId: circleWalletId,
      tokenId,
      amounts: ["1.5"],
      destinationAddress: address,
      sourceAddress: "0x9999999999999999999999999999999999999999",
      txHash: "0xdeadbeef",
    };

    const first = await applyInboundTransaction(provider);
    expect(first.status).toBe("credited");
    const second = await applyInboundTransaction(provider);
    expect(second.status).toBe("duplicate");

    const balance = await pool.query("select amount from balances where user_id = $1 and asset = 'USDC'", [userId]);
    expect(Number(balance.rows[0].amount)).toBe(101.5);

    const journals = await pool.query("select count(*)::int as n from journals where kind = 'circle_deposit'");
    expect(journals.rows[0].n).toBe(1);
    const unbalanced = await pool.query(
      `select j.id from journals j join journal_entries e on e.journal_id = j.id
       group by j.id having sum(e.debit) <> sum(e.credit)`,
    );
    expect(unbalanced.rowCount).toBe(0);
  });

  it("does not credit a pending inbound deposit, then credits it once on COMPLETE", async () => {
    const base = {
      id: nextProviderTx,
      blockchain: "BASE-SEPOLIA",
      transactionType: "INBOUND" as const,
      walletId: circleWalletId,
      tokenId,
      amounts: ["2.5"],
      destinationAddress: address,
      sourceAddress: "0x9999999999999999999999999999999999999999",
      txHash: "0xpending",
    };
    const pending = await applyInboundTransaction({ ...base, state: "CONFIRMED" as const });
    expect(pending.status).toBe("pending");
    const afterPending = await pool.query("select amount from balances where user_id = $1 and asset = 'USDC'", [userId]);
    expect(Number(afterPending.rows[0].amount)).toBe(100);

    const credited = await applyInboundTransaction({ ...base, state: "COMPLETE" as const });
    expect(credited.status).toBe("credited");
    const afterCredit = await pool.query("select amount from balances where user_id = $1 and asset = 'USDC'", [userId]);
    expect(Number(afterCredit.rows[0].amount)).toBe(102.5);

    const duplicate = await applyInboundTransaction({ ...base, state: "COMPLETE" as const });
    expect(duplicate.status).toBe("duplicate");
    const final = await pool.query("select amount from balances where user_id = $1 and asset = 'USDC'", [userId]);
    expect(Number(final.rows[0].amount)).toBe(102.5);
  });

  it("rejects an inbound transaction whose destination is not the recorded wallet", async () => {
    await expect(
      applyInboundTransaction({
        id: nextProviderTx,
        state: "COMPLETE",
        blockchain: "BASE-SEPOLIA",
        transactionType: "INBOUND",
        walletId: circleWalletId,
        tokenId,
        amounts: ["5"],
        destinationAddress: "0x1111111111111111111111111111111111111111",
        txHash: "0xbad",
      }),
    ).resolves.toMatchObject({ status: "ignored" });
    const count = await pool.query("select count(*)::int as n from transactions");
    expect(count.rows[0].n).toBe(0);
  });

  it("reserves, submits and settles a withdrawal with exact fee accounting", async () => {
    const quote = await quoteWithdrawal({ asset: "USDC", network: "Base", amount: "10" });
    expect(quote.fee).toBe("0.30000000");
    expect(quote.total).toBe("10.30000000");

    const { withdrawal } = await createWithdrawalRequest({
      user: { id: userId, kycStatus: "verified" } as never,
      asset: "USDC",
      network: "Base",
      address: destination,
      amount: "10",
      idempotencyKey: "integration-withdraw-1",
    });
    expect(withdrawal.status).toBe("awaiting_approval");

    let balance = await pool.query("select amount from balances where user_id = $1 and asset = 'USDC'", [userId]);
    expect(Number(balance.rows[0].amount)).toBe(89.7);

    await approveWithdrawal(withdrawal.id, "admin@damfi.test");
    const submitted = await executeWithdrawal(withdrawal.id, "admin@damfi.test");
    expect(submitted.status).toBe("submitted");
    expect(submitted.circleTransactionId).toBe(nextProviderTx);

    const settled = await applyWithdrawalProviderState(withdrawal.id, {
      id: nextProviderTx,
      state: "COMPLETE",
      blockchain: "BASE-SEPOLIA",
      transactionType: "OUTBOUND",
      walletId: circleWalletId,
      tokenId,
      amounts: ["10.000000"],
      destinationAddress: destination,
      txHash: "0xfeed",
    });
    expect(settled).toBe("settled");

    balance = await pool.query("select amount from balances where user_id = $1 and asset = 'USDC'", [userId]);
    expect(Number(balance.rows[0].amount)).toBe(89.7);

    const codes = await pool.query(
      `select la.code, sum(e.debit) as debit, sum(e.credit) as credit
       from journal_entries e join ledger_accounts la on la.id = e.account_id
       group by la.code order by la.code`,
    );
    const byCode = Object.fromEntries(codes.rows.map((r) => [r.code, { debit: Number(r.debit), credit: Number(r.credit) }]));
    expect(byCode[`customer:${userId}:USDC:available`].debit).toBe(10.3);
    expect(byCode[`customer:${userId}:USDC:reserved`].debit).toBe(10.3);
    expect(byCode[`customer:${userId}:USDC:reserved`].credit).toBe(10.3);
    expect(byCode["system:circle-clearing:USDC"].credit).toBe(10);
    expect(byCode["system:fee-revenue:USDC"].credit).toBe(0.3);

    const status = await pool.query("select status from withdrawal_requests where id = $1", [withdrawal.id]);
    expect(status.rows[0].status).toBe("completed");
  });

  it("releases the reservation after a definitive Circle rejection", async () => {
    failNextTransfer = true;
    const { withdrawal } = await createWithdrawalRequest({
      user: { id: userId, kycStatus: "verified" } as never,
      asset: "USDC",
      network: "Base",
      address: destination,
      amount: "10",
      idempotencyKey: "integration-withdraw-2",
    });
    await approveWithdrawal(withdrawal.id, "admin@damfi.test");
    await expect(executeWithdrawal(withdrawal.id, "admin@damfi.test")).rejects.toMatchObject({ status: 400 });

    const balance = await pool.query("select amount from balances where user_id = $1 and asset = 'USDC'", [userId]);
    expect(Number(balance.rows[0].amount)).toBe(100);
    const row = await pool.query("select status from withdrawal_requests where id = $1", [withdrawal.id]);
    expect(row.rows[0].status).toBe("failed");
    const reserved = await pool.query(
      `select coalesce(sum(e.credit - e.debit), 0) as v from journal_entries e
       join ledger_accounts la on la.id = e.account_id where la.code = $1`,
      [`customer:${userId}:USDC:reserved`],
    );
    expect(Number(reserved.rows[0].v)).toBe(0);
  });

  it("blocks an Ethereum withdrawal before reserving when the source wallet has no USDC", async () => {
    walletUsdcAmount = "0";
    const ethWalletId = crypto.randomUUID();
    await pool.query(
      `insert into circle_wallets (user_id, purpose, wallet_set_id, circle_wallet_id, circle_wallet_set_id, blockchain, address)
       select $1, 'customer', wallet_set_id, $2, circle_wallet_set_id, 'ETH-SEPOLIA', $3
       from circle_wallets where circle_wallet_id = $4`,
      [userId, ethWalletId, "0x1234567890AbcdEF1234567890aBcdef12345678", circleWalletId],
    );

    const liquidity = await getWithdrawalLiquidity(userId, "Ethereum");
    expect(liquidity.withdrawable).toBe(false);
    expect(liquidity.reason).toContain("Ethereum withdrawals are temporarily unavailable");

    await expect(
      createWithdrawalRequest({
        user: { id: userId, kycStatus: "verified" } as never,
        asset: "USDC",
        network: "Ethereum",
        address: destination,
        amount: "1",
        idempotencyKey: "integration-eth-no-liquidity",
      }),
    ).rejects.toMatchObject({ status: 409, code: "provider_liquidity" });

    const rows = await pool.query("select count(*)::int as n from withdrawal_requests where user_id = $1", [userId]);
    expect(rows.rows[0].n).toBe(0);
    const balance = await pool.query("select amount from balances where user_id = $1 and asset = 'USDC'", [userId]);
    expect(Number(balance.rows[0].amount)).toBe(100);
    const journals = await pool.query("select count(*)::int as n from journals");
    expect(journals.rows[0].n).toBe(0);
  });

  it("submits a withdrawal only once even if execution is retried", async () => {
    const { withdrawal } = await createWithdrawalRequest({
      user: { id: userId, kycStatus: "verified" } as never,
      asset: "USDC",
      network: "Base",
      address: destination,
      amount: "1",
      idempotencyKey: "integration-withdraw-duplicate",
    });
    await approveWithdrawal(withdrawal.id, "admin@damfi.test");
    await executeWithdrawal(withdrawal.id, "admin@damfi.test");
    await expect(executeWithdrawal(withdrawal.id, "admin@damfi.test")).rejects.toMatchObject({ status: 409 });
    expect(transferPosts).toBe(1);
    const rows = await pool.query("select count(*)::int as n from withdrawal_requests where user_id = $1", [userId]);
    expect(rows.rows[0].n).toBe(1);
  });

  it("enforces wallet ownership", async () => {
    const owned = await getOwnedWallet(userId, dbWalletId);
    expect(owned.circleWalletId).toBe(circleWalletId);
    await expect(getOwnedWallet(otherUserId, dbWalletId)).rejects.toMatchObject({ status: 404 });
  });
});
