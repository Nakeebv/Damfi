import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { transactions } from "@/db/schema";
import { requireKyc, requireUser } from "@/lib/auth";
import { ApiError, assertSameOrigin, readJson, route } from "@/lib/http";
import { credit, debit, record } from "@/lib/ledger";
import { releaseCustomerReserve, reserveCustomerFunds, settleCustomerReserve } from "@/lib/double-entry";
import { NETWORKS, validateAddress } from "@/lib/networks";
import { NoahError, isNoahLive, noahApi, noahCrypto, noahNetwork, type NoahCrypto } from "@/lib/noah";
import { firstIssue, cryptoWithdrawalSchema } from "@/lib/validation";
import { enforceRateLimit, userKey } from "@/lib/rate-limit";

const splitName = (n: string) => {
  const parts = n.trim().split(/\s+/);
  return { FirstName: parts[0] || "Customer", LastName: parts.slice(1).join(" ") || parts[0] || "Customer" };
};

function isDefiniteRejection(error: unknown) {
  return error instanceof NoahError && [400, 401, 403, 404, 422].includes(error.status);
}

/**
 * POST /api/transfers/crypto — on-chain withdrawal with a two-phase ledger:
 * reserve available -> submit -> settle (accepted) / release (definite reject)
 * or preserve the reservation when the provider outcome is uncertain.
 */
export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireUser();
  await enforceRateLimit(userKey(user.id, "crypto-withdraw"), 10, 60_000);
  if (!isNoahLive()) {
    return NextResponse.json(
      { error: "On-chain withdrawals aren't available on this account.", code: "provider_unavailable" },
      { status: 503 },
    );
  }
  requireKyc(user);

  const parsed = cryptoWithdrawalSchema.safeParse(await readJson(req));
  if (!parsed.success) throw new ApiError(400, firstIssue(parsed.error));
  const { asset, network, address, amount, recipientName: rawName } = parsed.data;

  const net = NETWORKS[asset]?.find((n) => n.id === network);
  if (!net) throw new ApiError(400, "Choose a supported network for this asset");
  if (!validateAddress(net.kind, address)) {
    throw new ApiError(400, `That doesn't look like a valid ${net.label} address`);
  }
  if (!Number.isFinite(amount) || amount <= 0) throw new ApiError(400, "Amount must be greater than zero");

  const recipientName = rawName || user.fullName;
  const total = amount;
  const suppliedKey = req.headers.get("idempotency-key")?.trim();
  const requestHash = crypto
    .createHash("sha256")
    .update([user.id, asset, net.id, address.trim(), total.toFixed(8), recipientName].join("|"))
    .digest("hex");
  const idempotencyKey = ("withdraw:" + (suppliedKey || requestHash)).slice(0, 200);

  const [existing] = await db
    .select({ id: transactions.id, status: transactions.status, meta: transactions.meta })
    .from(transactions)
    .where(eq(transactions.idempotencyKey, idempotencyKey))
    .limit(1);
  if (existing) return NextResponse.json({ ok: true, duplicate: true, id: existing.id, status: existing.status });

  const id = crypto.randomUUID();
  try {
    await db.transaction(async (tx) => {
      await debit(tx, user.id, asset, total);
      const created = await record(tx, {
        id,
        userId: user.id,
        kind: "withdraw",
        asset,
        amount: (-total).toFixed(8),
        fee: "0",
        status: "pending",
        title: `Withdraw ${asset} · ${net.label}`,
        counterparty: `${address.slice(0, 6)}…${address.slice(-4)}`,
        idempotencyKey,
        meta: { address, network: net.id, phase: "reserved" },
      });
      const { journalId } = await reserveCustomerFunds(tx, {
        userId: user.id,
        asset,
        amount: total,
        reference: `withdraw-reserve:${id}`,
        idempotencyKey: `withdraw-reserve:${id}`,
        metadata: { transactionId: id, network: net.id },
      });
      await tx
        .update(transactions)
        .set({ meta: { ...created.meta, reserveJournalId: journalId } })
        .where(eq(transactions.id, id));
    });
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      const [dupe] = await db
        .select({ id: transactions.id, status: transactions.status })
        .from(transactions)
        .where(eq(transactions.idempotencyKey, idempotencyKey))
        .limit(1);
      if (dupe) return NextResponse.json({ ok: true, duplicate: true, id: dupe.id, status: dupe.status });
    }
    throw error;
  }

  let providerRef: string;
  let publicId: string | undefined;
  try {
    const res = await noahApi.withdraw({
      CryptoCurrency: noahCrypto(asset as NoahCrypto),
      Network: noahNetwork(net.id),
      Amount: String(amount),
      GrossAmount: true,
      DestinationAddress: { Address: address },
      Nonce: id,
      ExternalID: id,
      Metadata: { userId: user.id },
      TravelRule: {
        Originator: { Type: "Individual", FullName: splitName(user.fullName), AccountNumber: user.id },
        Beneficiary: { Type: "Individual", FullName: splitName(recipientName) },
      },
    });
    providerRef = res.Transaction.ID;
    publicId = res.Transaction.PublicID;
  } catch (error) {
    if (isDefiniteRejection(error)) {
      await db.transaction(async (tx) => {
        await releaseCustomerReserve(tx, {
          userId: user.id,
          asset,
          amount: total,
          reference: `withdraw-release:${id}`,
          idempotencyKey: `withdraw-release:${id}`,
          metadata: { transactionId: id },
        });
        await credit(tx, user.id, asset, total);
        await tx
          .update(transactions)
          .set({ status: "failed", meta: { address, network: net.id, phase: "released" } })
          .where(eq(transactions.id, id));
      });
      throw error;
    }
    await db
      .update(transactions)
      .set({ meta: { address, network: net.id, phase: "uncertain" } })
      .where(eq(transactions.id, id));
    return NextResponse.json({ ok: true, id, status: "pending", uncertain: true }, { status: 202 });
  }

  try {
    await db.transaction(async (tx) => {
      const { journalId } = await settleCustomerReserve(tx, {
        userId: user.id,
        asset,
        amount: total,
        reference: `withdraw-settle:${id}`,
        idempotencyKey: `withdraw-settle:${id}`,
        metadata: { transactionId: id, providerRef },
      });
      await tx
        .update(transactions)
        .set({
          noahRef: providerRef,
          status: "pending",
          meta: {
            address,
            network: net.id,
            phase: "submitted",
            settlementJournalId: journalId,
            ...(publicId ? { hash: publicId } : {}),
          },
        })
        .where(eq(transactions.id, id));
    });
  } catch (error) {
    console.error("[withdraw] provider accepted but local settlement recognition failed", id);
    await db
      .update(transactions)
      .set({
        noahRef: providerRef,
        meta: { address, network: net.id, phase: "uncertain", ...(publicId ? { hash: publicId } : {}) },
      })
      .where(eq(transactions.id, id));
    return NextResponse.json({ ok: true, id, status: "pending", uncertain: true }, { status: 202 });
  }

  return NextResponse.json({ ok: true, id, status: "pending" });
});
