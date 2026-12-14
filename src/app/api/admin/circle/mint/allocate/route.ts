import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { circleMintDeposits, transactions, users } from "@/db/schema";
import { requireAdminPermission, writeAdminAudit } from "@/lib/admin-access";
import { ApiError, readJson, route } from "@/lib/http";
import { parseDecimal, toDbFixed8 } from "@/lib/decimal";
import { postMintAllocation } from "@/lib/circle/ledger";
import { getCircleConfig } from "@/lib/circle/config";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/circle/mint/allocate { depositId, userId, reason }
 *
 * The only path that turns an unmatched business receipt into a customer
 * balance. It requires an explicit admin, a reason, and a completed deposit.
 */
export const POST = route(async (req: Request) => {
  const { user: admin } = await requireAdminPermission("finance.approve");
  const body = await readJson(req);
  const depositId = typeof body.depositId === "string" ? body.depositId : "";
  const userIdInput = typeof body.userId === "string" ? body.userId : "";
  const userEmail = typeof body.userEmail === "string" ? body.userEmail.trim().toLowerCase() : "";
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "";
  if (!depositId || (!userIdInput && !userEmail)) throw new ApiError(400, "Choose a receipt and a customer");
  if (reason.length < 5) throw new ApiError(400, "A reason of at least 5 characters is required");

  const [deposit] = await db.select().from(circleMintDeposits).where(eq(circleMintDeposits.id, depositId)).limit(1);
  if (!deposit) throw new ApiError(404, "Receipt not found");
  if (deposit.allocationStatus !== "unmatched") throw new ApiError(409, "This receipt was already allocated or ignored");
  if (deposit.status !== "complete") throw new ApiError(409, "Only a completed Circle Mint receipt can be allocated");
  if (deposit.currency !== "USD" && deposit.currency !== "EUR") throw new ApiError(422, "Unsupported receipt currency");

  const [customer] = await db
    .select()
    .from(users)
    .where(userIdInput ? eq(users.id, userIdInput) : eq(users.email, userEmail))
    .limit(1);
  if (!customer) throw new ApiError(404, "Customer not found");
  const userId = customer.id;

  const amount = parseDecimal(deposit.amount);
  if (amount <= 0n) throw new ApiError(422, "Receipt amount is not positive");
  const amountDb = toDbFixed8(amount);
  const config = getCircleConfig();

  const result = await db.transaction(async (tx) => {
    const [claimed] = await tx
      .update(circleMintDeposits)
      .set({ allocationStatus: "allocated", allocatedUserId: userId, updatedAt: new Date() })
      .where(eq(circleMintDeposits.id, depositId))
      .returning();
    if (!claimed) throw new ApiError(409, "Receipt allocation changed. Refresh and try again.");

    const { journalId } = await postMintAllocation(tx, {
      userId,
      currency: deposit.currency as "USD" | "EUR",
      amount: amountDb,
      depositId,
    });

    const [ledgerTransaction] = await tx
      .insert(transactions)
      .values({
        userId,
        kind: "funding",
        asset: deposit.currency,
        amount: amountDb,
        fee: "0",
        status: "completed",
        title: `Circle Mint ${deposit.currency} funding`,
        counterparty: deposit.senderName ?? "Circle Mint wire",
        provider: "circle",
        circleRef: `mint:${depositId}`,
        idempotencyKey: `mint-alloc:${depositId}`,
        meta: {
          provider: "circle",
          rail: "circle_mint_wire",
          depositId,
          trackingRef: deposit.trackingRef,
          journalId,
          environment: config.environment,
        },
      })
      .returning({ id: transactions.id });

    await tx
      .update(circleMintDeposits)
      .set({ journalId, transactionId: ledgerTransaction.id, updatedAt: new Date() })
      .where(eq(circleMintDeposits.id, depositId));

    return { journalId, transactionId: ledgerTransaction.id };
  });

  await writeAdminAudit({
    actorEmail: admin.email,
    action: "circle.mint.allocate",
    entity: "circle_mint_deposit",
    entityId: depositId,
    before: { allocationStatus: "unmatched" },
    after: { allocationStatus: "allocated", userId, ...result },
    reason,
  });

  return NextResponse.json({ ok: true, ...result });
});
