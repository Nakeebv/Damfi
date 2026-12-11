import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { transactions, users, webhookEvents } from "@/db/schema";
import { credit, type Tx } from "@/lib/ledger";
import { customerAccountCode, postJournal, releaseCustomerReserve, reverseJournal, settleCustomerReserve, SYSTEM_ACCOUNTS } from "@/lib/double-entry";
import { verifyNoahSignature } from "@/lib/noah/webhook";
import { clientKey, enforceRateLimit } from "@/lib/rate-limit";

/**
 * Noah webhook receiver — configure in Noah Dashboard → API → Webhooks:
 *   URL: https://<your-domain>/api/webhooks/noah
 *   Events: Customer, FiatDeposit, Transaction
 *
 * Signature is verified over the raw body before any database work. Event
 * persistence and financial processing share one DB transaction: if processing
 * throws, the event row rolls back and a provider retry can safely reprocess it.
 */
type Evt = {
  EventType: string;
  EventVersion?: number;
  Data: Record<string, any>;
};

const isUuid = (s: unknown): s is string =>
  typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

/**
 * Resolve the DamFi owner from either the DamFi UUID echoed as CustomerID or
 * Noah's own customer reference stored in users.noah_customer_id.
 */
async function resolveUserId(tx: Tx, raw: unknown): Promise<string | null> {
  if (typeof raw !== "string" || !raw) return null;
  if (isUuid(raw)) {
    const [byId] = await tx.select({ id: users.id }).from(users).where(eq(users.id, raw)).limit(1);
    if (byId) return byId.id;
  }
  const [byNoah] = await tx.select({ id: users.id }).from(users).where(eq(users.noahCustomerId, raw)).limit(1);
  return byNoah?.id ?? null;
}

export async function POST(req: Request) {
  await enforceRateLimit(clientKey(req, "webhook"), 1000, 60_000);
  const raw = await req.text();
  if (!verifyNoahSignature(raw, req.headers.get("webhook-signature"))) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let evt: Evt;
  try {
    evt = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const d = evt.Data ?? {};
  const eventId = `${evt.EventType}:${d.ID ?? d.CustomerID}:${evt.EventVersion ?? ""}:${d.Status ?? ""}`;

  const result = await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(webhookEvents)
      .values({ id: eventId, type: evt.EventType, payload: evt })
      .onConflictDoNothing()
      .returning({ id: webhookEvents.id });
    if (!inserted.length) return { duplicate: true as const };

    switch (evt.EventType) {
      case "Customer": {
        const status = d.Verifications?.Status ?? d.Status;
        const mapped = status === "Approved" ? "verified" : status === "Declined" ? "declined" : "pending";
        const ownerId = await resolveUserId(tx, d.CustomerID);
        if (ownerId) {
          await tx.update(users).set({ kycStatus: mapped, noahCustomerId: d.CustomerID }).where(eq(users.id, ownerId));
        }
        break;
      }

      case "FiatDeposit": {
        const ownerId = await resolveUserId(tx, d.CustomerID);
        if (!ownerId) break;
        const asset = d.FiatCurrency === "EUR" ? "EUR" : "USD";
        const amount = Number(d.FiatAmount);
        if (!Number.isFinite(amount) || amount <= 0) break;
        const [existing] = await tx.select().from(transactions).where(eq(transactions.noahRef, d.ID)).limit(1);
        if (existing?.status === "completed") break;
        const status = d.Status === "Settled" ? "completed" : d.Status === "Failed" ? "failed" : "pending";
        let transactionId = existing?.id;
        if (existing) {
          await tx.update(transactions).set({ status }).where(eq(transactions.id, existing.id));
        } else {
          const [created] = await tx
            .insert(transactions)
            .values({
              userId: ownerId,
              kind: "deposit",
              asset,
              amount: amount.toFixed(8),
              status,
              title: `${asset} bank deposit`,
              counterparty: d.Sender?.FullName ?? "Bank transfer",
              noahRef: d.ID,
              provider: "noah",
              meta: { provider: "noah", rail: d.PaymentMethodType, reference: d.Reference },
            })
            .returning({ id: transactions.id });
          transactionId = created.id;
        }
        if (status === "completed" && transactionId) {
          const { journalId } = await postJournal(tx, {
            reference: `webhook:deposit:${d.ID}`,
            kind: "fiat_deposit",
            description: `Verified ${asset} fiat deposit`,
            idempotencyKey: `webhook:deposit:${d.ID}`,
            metadata: { eventId, transactionId, asset, amount },
            entries: [
              {
                code: SYSTEM_ACCOUNTS.providerSettlement(asset),
                name: `Provider settlement (${asset})`,
                type: "asset",
                currency: asset,
                isSystem: true,
                debit: amount,
              },
              {
                code: customerAccountCode(ownerId, asset),
                name: `Customer ${asset} available balance`,
                type: "liability",
                currency: asset,
                ownerUserId: ownerId,
                credit: amount,
              },
            ],
          });
          await tx
            .update(transactions)
            .set({ meta: { rail: d.PaymentMethodType, reference: d.Reference, journalId } })
            .where(eq(transactions.id, transactionId));
          await credit(tx, ownerId, asset, amount);
        }
        break;
      }

      case "Transaction": {
        const [row] = isUuid(d.ExternalID)
          ? await tx.select().from(transactions).where(eq(transactions.id, d.ExternalID)).limit(1)
          : await tx.select().from(transactions).where(eq(transactions.noahRef, d.ID)).limit(1);
        if (!row || row.status !== "pending") break;
        const amount = Math.abs(Number(row.amount));
        const asset = row.asset;
        const meta = (row.meta ?? {}) as Record<string, unknown>;
        const phase = typeof meta.phase === "string" ? meta.phase : null;

        if (d.Status === "Settled") {
          if (phase === "reserved" || phase === "uncertain") {
            const settled = await settleCustomerReserve(tx, {
              userId: row.userId,
              asset,
              amount,
              reference: `webhook:settle:${row.id}`,
              idempotencyKey: `webhook:settle:${row.id}`,
              metadata: { eventId, transactionId: row.id },
            });
            await tx
              .update(transactions)
              .set({ status: "completed", noahRef: row.noahRef ?? d.ID, meta: { ...meta, phase: "settled", settlementJournalId: settled.journalId } })
              .where(eq(transactions.id, row.id));
          } else {
            await tx
              .update(transactions)
              .set({ status: "completed", noahRef: row.noahRef ?? d.ID })
              .where(eq(transactions.id, row.id));
          }
        } else if (d.Status === "Failed") {
          await tx.update(transactions).set({ status: "failed" }).where(eq(transactions.id, row.id));
          if (phase === "submitted" && typeof meta.settlementJournalId === "string") {
            const reversal = await reverseJournal(tx, meta.settlementJournalId, {
              reference: `webhook:reverse-settlement:${row.id}`,
              description: `Provider failure: reverse settlement for ${row.kind}`,
              idempotencyKey: `webhook:reverse-settlement:${row.id}`,
              metadata: { eventId, transactionId: row.id },
            });
            const released = await releaseCustomerReserve(tx, {
              userId: row.userId,
              asset,
              amount,
              reference: `webhook:release:${row.id}`,
              idempotencyKey: `webhook:release:${row.id}`,
              metadata: { eventId, transactionId: row.id },
            });
            await tx
              .update(transactions)
              .set({ meta: { ...meta, phase: "released", reversalJournalId: reversal.journalId, releaseJournalId: released.journalId } })
              .where(eq(transactions.id, row.id));
          } else if (phase === "reserved" || phase === "uncertain") {
            const released = await releaseCustomerReserve(tx, {
              userId: row.userId,
              asset,
              amount,
              reference: `webhook:release:${row.id}`,
              idempotencyKey: `webhook:release:${row.id}`,
              metadata: { eventId, transactionId: row.id },
            });
            await tx
              .update(transactions)
              .set({ meta: { ...meta, phase: "released", releaseJournalId: released.journalId } })
              .where(eq(transactions.id, row.id));
          } else if (typeof meta.journalId === "string") {
            const refund = await reverseJournal(tx, meta.journalId, {
              reference: `webhook:refund:${row.id}`,
              description: `Provider failure refund for ${row.kind}`,
              idempotencyKey: `webhook:refund:${row.id}`,
              metadata: { eventId, transactionId: row.id },
            });
            await tx
              .update(transactions)
              .set({ meta: { ...meta, refundJournalId: refund.journalId } })
              .where(eq(transactions.id, row.id));
          } else {
            const { journalId } = await postJournal(tx, {
              reference: `webhook:refund:${row.id}`,
              kind: "provider_refund",
              description: `Provider failure refund for ${row.kind}`,
              idempotencyKey: `webhook:refund:${row.id}`,
              metadata: { eventId, transactionId: row.id },
              entries: [
                {
                  code: SYSTEM_ACCOUNTS.providerClearing(asset),
                  name: `Provider clearing (${asset})`,
                  type: "asset",
                  currency: asset,
                  isSystem: true,
                  debit: amount,
                },
                {
                  code: customerAccountCode(row.userId, asset),
                  name: `Customer ${asset} available balance`,
                  type: "liability",
                  currency: asset,
                  ownerUserId: row.userId,
                  credit: amount,
                },
              ],
            });
            await tx
              .update(transactions)
              .set({ meta: { ...meta, refundJournalId: journalId } })
              .where(eq(transactions.id, row.id));
          }
          await credit(tx, row.userId, asset as "USD" | "EUR" | "USDC" | "BTC" | "ETH", amount);
        }
        break;
      }
    }
    return { duplicate: false as const };
  });

  return NextResponse.json({ ok: true, duplicate: result.duplicate });
}
