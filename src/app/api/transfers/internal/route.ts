import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { eq, or } from "drizzle-orm";
import { db } from "@/db";
import { transactions, users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { ApiError, assertSameOrigin, readJson, route } from "@/lib/http";
import { credit, debit, getBalances, record } from "@/lib/ledger";
import { customerAccountCode, postJournal } from "@/lib/double-entry";
import { firstIssue, internalTransferSchema } from "@/lib/validation";
import { enforceRateLimit, userKey } from "@/lib/rate-limit";

/**
 * POST /api/transfers/internal — instant, free DamFi-to-DamFi transfer.
 *
 * Optional Idempotency-Key header: a retried request with the same key returns
 * the original transfer instead of debiting the sender twice. The unique
 * database index on transactions.idempotency_key is the final guard under
 * concurrency; a conflicting transaction rolls back both ledger legs.
 */
export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const sender = await requireUser();
  await enforceRateLimit(userKey(sender.id, "transfer"), 60, 60_000);

  const rawKey = req.headers.get("idempotency-key")?.trim() ?? "";
  if (rawKey && rawKey.length < 8) throw new ApiError(400, "Idempotency key is too short");
  const idempotencyKey = rawKey ? rawKey.slice(0, 200) : null;

  const parsed = internalTransferSchema.safeParse(await readJson(req));
  if (!parsed.success) throw new ApiError(400, firstIssue(parsed.error));
  const { asset, amount, note } = parsed.data;
  const to = parsed.data.to.replace(/^@/, "").toLowerCase();

  const [recipient] = await db
    .select()
    .from(users)
    .where(or(eq(users.tag, to), eq(users.email, to)))
    .limit(1);
  if (!recipient) throw new ApiError(404, "No DamFi account found for that tag or email");
  if (recipient.id === sender.id) throw new ApiError(400, "You can't send money to yourself");

  if (idempotencyKey) {
    const [existing] = await db
      .select()
      .from(transactions)
      .where(eq(transactions.idempotencyKey, idempotencyKey))
      .limit(1);
    if (existing) {
      const meta = (existing.meta ?? {}) as Record<string, unknown>;
      return NextResponse.json({
        ok: true,
        duplicate: true,
        id: existing.id,
        recipient: {
          name: String(meta.recipientName ?? "DamFi customer"),
          tag: String(meta.recipientTag ?? to),
        },
      });
    }
  }

  let transferId: string;
  try {
    transferId = await db.transaction(async (tx) => {
      // The sender cannot check their own balance here; debit() enforces it with
      // a conditional UPDATE so concurrent sends can never overdraw the account.
      await debit(tx, sender.id, asset, amount);
      await credit(tx, recipient.id, asset, amount);
      const transferId = crypto.randomUUID();
      await record(tx, {
        id: transferId,
        userId: sender.id,
        kind: "send",
        asset,
        amount: (-amount).toFixed(8),
        title: `Sent to @${recipient.tag}`,
        counterparty: recipient.fullName,
        idempotencyKey,
        meta: {
          note,
          recipientTag: recipient.tag,
          recipientName: recipient.fullName,
          source: "DAMFI_INTERNAL_P2P",
        },
      });
      const received = await record(tx, {
        userId: recipient.id,
        kind: "receive",
        asset,
        amount: amount.toFixed(8),
        title: `Received from @${sender.tag}`,
        counterparty: sender.fullName,
        meta: {
          note,
          senderTag: sender.tag,
          senderName: sender.fullName,
          source: "DAMFI_INTERNAL_P2P",
          transferId,
        },
      });
      const { journalId } = await postJournal(tx, {
        reference: `p2p:${transferId}`,
        kind: "internal_p2p",
        description: `DamFi-to-DamFi transfer from @${sender.tag} to @${recipient.tag}`,
        idempotencyKey: idempotencyKey ? `p2p:${idempotencyKey}` : null,
        metadata: { transferId, senderId: sender.id, recipientId: recipient.id, asset, amount },
        entries: [
          {
            code: customerAccountCode(sender.id, asset),
            name: `Customer ${asset} available balance`,
            type: "liability",
            currency: asset,
            ownerUserId: sender.id,
            debit: amount,
          },
          {
            code: customerAccountCode(recipient.id, asset),
            name: `Customer ${asset} available balance`,
            type: "liability",
            currency: asset,
            ownerUserId: recipient.id,
            credit: amount,
          },
        ],
      });
      await tx
        .update(transactions)
        .set({ meta: { note, recipientTag: recipient.tag, recipientName: recipient.fullName, source: "DAMFI_INTERNAL_P2P", journalId } })
        .where(eq(transactions.id, transferId));
      await tx
        .update(transactions)
        .set({ meta: { note, senderTag: sender.tag, senderName: sender.fullName, source: "DAMFI_INTERNAL_P2P", transferId, journalId } })
        .where(eq(transactions.id, received.id));
      return transferId;
    });
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "23505" && idempotencyKey) {
      const [existing] = await db
        .select()
        .from(transactions)
        .where(eq(transactions.idempotencyKey, idempotencyKey))
        .limit(1);
      if (existing) {
        const meta = (existing.meta ?? {}) as Record<string, unknown>;
        return NextResponse.json({
          ok: true,
          duplicate: true,
          id: existing.id,
          recipient: {
            name: String(meta.recipientName ?? recipient.fullName),
            tag: String(meta.recipientTag ?? recipient.tag),
          },
        });
      }
    }
    throw error;
  }

  const balances = await getBalances(sender.id);
  return NextResponse.json({
    ok: true,
    duplicate: false,
    id: transferId,
    recipient: { name: recipient.fullName, tag: recipient.tag },
    amount,
    asset,
    remaining: balances[asset as keyof typeof balances] ?? 0,
  });
});
