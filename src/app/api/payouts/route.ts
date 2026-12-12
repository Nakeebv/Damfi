import { NextResponse } from "next/server";
import { getCapabilities } from "@/lib/capabilities";
import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { providerQuotes, transactions } from "@/db/schema";
import { requireKyc, requireUser } from "@/lib/auth";
import { ApiError, assertSameOrigin, readJson, route } from "@/lib/http";
import { credit, debit, record } from "@/lib/ledger";
import { releaseCustomerReserve, reserveCustomerFunds, settleCustomerReserve } from "@/lib/double-entry";
import { countryName } from "@/lib/geo";
import { NoahError, isNoahLive, noahApi, noahCrypto } from "@/lib/noah";
import { firstIssue, payoutSchema } from "@/lib/validation";
import { enforceRateLimit, userKey } from "@/lib/rate-limit";

/**
 * POST /api/payouts — Noah sell execution with a two-phase ledger lifecycle:
 *   1. reserve available funds (available -> reserved) before any provider write
 *   2. submit with a stable ExternalID/Nonce
 *   3. on success: reserved -> provider clearing
 *      on definite rejection: reserved -> available
 *      on timeout/5xx: leave reserved and mark uncertain for reconciliation
 */
export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireUser();
  await enforceRateLimit(userKey(user.id, "payout-execute"), 10, 60_000);

  if (!isNoahLive() || !getCapabilities().payouts) {
    return NextResponse.json(
      { error: "Bank and mobile-money payouts aren't available on this account.", code: "provider_unavailable" },
      { status: 503 },
    );
  }
  requireKyc(user);

  const parsed = payoutSchema.safeParse(await readJson(req));
  if (!parsed.success) throw new ApiError(400, firstIssue(parsed.error));
  const body = parsed.data;
  const source = "USD";
  const holder = String(
    body.form?.AccountHolderName ?? body.form?.FullName ?? body.form?.AccountName ?? "Recipient",
  );

  const authorized = body.cryptoAuthorized;
  if (!authorized || authorized <= 0) throw new ApiError(400, "Missing authorized amount. Review the transfer again.");
  const formSessionId = body.formSessionId;
  if (!formSessionId) throw new ApiError(400, "Missing payout session. Review the transfer again.");
  const fiatAmount = body.fiatAmount;

  const [quote] = await db
    .select({ id: providerQuotes.id, expiry: providerQuotes.expiry, status: providerQuotes.status })
    .from(providerQuotes)
    .where(and(eq(providerQuotes.userId, user.id), eq(providerQuotes.formSessionId, formSessionId)))
    .limit(1);
  if (quote && (quote.status !== "active" || quote.expiry.getTime() <= Date.now())) {
    throw new ApiError(409, "The provider quote has expired. Request a fresh quote before sending.");
  }

  const suppliedKey = req.headers.get("idempotency-key")?.trim();
  const idempotencyKey = ("payout:" + (suppliedKey || formSessionId)).slice(0, 200);
  const [existing] = await db
    .select({ id: transactions.id, status: transactions.status, meta: transactions.meta })
    .from(transactions)
    .where(eq(transactions.idempotencyKey, idempotencyKey))
    .limit(1);
  if (existing) {
    return NextResponse.json({ ok: true, duplicate: true, id: existing.id, status: existing.status });
  }

  const id = crypto.randomUUID();
  try {
    await db.transaction(async (tx) => {
      await debit(tx, user.id, source, authorized);
      const created = await record(tx, {
        id,
        userId: user.id,
        kind: "payout",
        asset: source,
        amount: (-authorized).toFixed(8),
        status: "pending",
        title: `Payout to ${countryName(body.country)}`,
        counterparty: holder,
        provider: "noah",
        idempotencyKey,
        meta: {
          provider: "noah",
          country: body.country,
          currency: body.currency,
          fiatAmount: fiatAmount ?? null,
          channelId: body.channelId,
          phase: "reserved",
        },
      });
      const { journalId } = await reserveCustomerFunds(tx, {
        userId: user.id,
        asset: source,
        amount: authorized,
        reference: `payout-reserve:${id}`,
        idempotencyKey: `payout-reserve:${id}`,
        metadata: { transactionId: id },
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
  try {
    const res = await noahApi.createSell({
      CryptoCurrency: noahCrypto("USDC"),
      ...(fiatAmount !== undefined ? { FiatAmount: String(fiatAmount) } : {}),
      CryptoAuthorizedAmount: String(authorized),
      FormSessionID: formSessionId,
      Nonce: id,
      ExternalID: id,
    });
    providerRef = res.Transaction.ID;
  } catch (error) {
    const definiteRejection =
      error instanceof NoahError && [400, 401, 403, 404, 422].includes(error.status);
    if (definiteRejection) {
      await db.transaction(async (tx) => {
        await releaseCustomerReserve(tx, {
          userId: user.id,
          asset: source,
          amount: authorized,
          reference: `payout-release:${id}`,
          idempotencyKey: `payout-release:${id}`,
          metadata: { transactionId: id },
        });
        await credit(tx, user.id, source, authorized);
        await tx
          .update(transactions)
          .set({ provider: "noah", status: "failed", meta: { provider: "noah", country: body.country, currency: body.currency, fiatAmount: fiatAmount ?? null, channelId: body.channelId, phase: "released" } })
          .where(eq(transactions.id, id));
      });
      throw error;
    }

    // Timeout, network failure or provider 5xx: the write may have succeeded.
    // Never release the reservation automatically; expose it for reconciliation.
    await db
      .update(transactions)
      .set({
        meta: {
          country: body.country,
          currency: body.currency,
          fiatAmount: fiatAmount ?? null,
          channelId: body.channelId,
          phase: "uncertain",
        },
      })
      .where(eq(transactions.id, id));
    return NextResponse.json({ ok: true, id, status: "pending", uncertain: true }, { status: 202 });
  }

  try {
    await db.transaction(async (tx) => {
      const { journalId } = await settleCustomerReserve(tx, {
        userId: user.id,
        asset: source,
        amount: authorized,
        reference: `payout-settle:${id}`,
        idempotencyKey: `payout-settle:${id}`,
        metadata: { transactionId: id, providerRef },
      });
      await tx
        .update(transactions)
        .set({
          noahRef: providerRef,
          provider: "noah",
          status: "pending",
          meta: {
            provider: "noah",
            country: body.country,
            currency: body.currency,
            fiatAmount: fiatAmount ?? null,
            channelId: body.channelId,
            phase: "submitted",
            settlementJournalId: journalId,
          },
        })
        .where(eq(transactions.id, id));
      if (quote) {
        await tx
          .update(providerQuotes)
          .set({ status: "consumed", consumedAt: new Date() })
          .where(eq(providerQuotes.id, quote.id));
      }
    });
  } catch (error) {
    // Provider accepted but local recognition failed. Keep the reservation; the
    // webhook or an operator can reconcile using ExternalID/Nonce = id.
    console.error("[payout] provider accepted but local settlement recognition failed", id);
    await db
      .update(transactions)
      .set({
        noahRef: providerRef,
        provider: "noah",
        meta: {
          provider: "noah",
          country: body.country,
          currency: body.currency,
          fiatAmount: fiatAmount ?? null,
          channelId: body.channelId,
          phase: "uncertain",
        },
      })
      .where(eq(transactions.id, id));
    return NextResponse.json({ ok: true, id, status: "pending", uncertain: true }, { status: 202 });
  }

  return NextResponse.json({ ok: true, id, status: "pending" });
});
