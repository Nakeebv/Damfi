import { NextResponse } from "next/server";
import { requireKyc, requireUser } from "@/lib/auth";
import { ApiError, assertSameOrigin, readJson, route } from "@/lib/http";
import { enforceRateLimit, userKey } from "@/lib/rate-limit";
import { getCircleCapabilities } from "@/lib/circle/capabilities";
import { createWithdrawalRequest, executeWithdrawal, getOwnWithdrawal, publicWithdrawal } from "@/lib/circle/withdrawals";
import { writeAdminAudit } from "@/lib/admin-access";
import { circleWithdrawalSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/**
 * POST /api/circle/withdrawals — create a reserved withdrawal request.
 *
 * Reserves the customer's balance, applies the configured review policy, and
 * automatically submits ordinary eligible withdrawals to Circle. Manual review
 * is reserved for explicitly configured policy conditions.
 */
export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireUser();
  await enforceRateLimit(userKey(user.id, "circle-withdraw"), 10, 60_000);

  const capabilities = getCircleCapabilities();
  if (!capabilities.withdrawals.available) {
    return NextResponse.json(
      { error: "Crypto withdrawals aren't available on this account.", code: "provider_unavailable" },
      { status: 503 },
    );
  }
  requireKyc(user);

  const suppliedKey = req.headers.get("idempotency-key")?.trim() ?? "";
  if (suppliedKey.length < 8) throw new ApiError(400, "An Idempotency-Key header of at least 8 characters is required");
  if (suppliedKey.length > 120) throw new ApiError(400, "Idempotency key is too long");

  const parsed = circleWithdrawalSchema.safeParse(await readJson(req));
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Check the withdrawal details");

  const { withdrawal: created, duplicate } = await createWithdrawalRequest({
    user,
    asset: parsed.data.asset,
    network: parsed.data.network,
    address: parsed.data.address,
    amount: parsed.data.amount,
    idempotencyKey: suppliedKey,
  });

  let withdrawal = created;
  const approvalMode = (created.metadata as Record<string, unknown>)?.approvalMode;
  if (created.status === "approved" && approvalMode === "automatic") {
    try {
      withdrawal = await executeWithdrawal(created.id, "system:auto-withdrawal");
      await writeAdminAudit({
        actorEmail: "system:auto-withdrawal",
        action: "circle.withdrawal.auto_submit",
        entity: "withdrawal",
        entityId: created.id,
        after: { status: withdrawal.status, circleTransactionId: withdrawal.circleTransactionId },
        reason: "Automatic withdrawal policy satisfied",
      });
    } catch {
      withdrawal = (await getOwnWithdrawal(user.id, created.id)) ?? created;
    }
  }

  const reviewRequired = withdrawal.status === "awaiting_approval";
  const uncertain = withdrawal.status === "submission_uncertain";
  return NextResponse.json(
    {
      ok: true,
      duplicate,
      reviewRequired,
      withdrawal: publicWithdrawal(withdrawal),
      next: reviewRequired
        ? "This withdrawal requires review before it can be sent."
        : withdrawal.status === "completed"
          ? "Your withdrawal is complete."
          : uncertain
            ? "Your withdrawal is being reconciled. Do not resubmit."
            : withdrawal.status === "failed"
              ? "Your withdrawal could not be submitted. The reservation was released."
              : "Your withdrawal was submitted to the network.",
    },
    { status: uncertain ? 202 : duplicate ? 200 : 201 },
  );
});
