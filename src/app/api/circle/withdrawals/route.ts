import { NextResponse } from "next/server";
import { requireKyc, requireUser } from "@/lib/auth";
import { ApiError, assertSameOrigin, readJson, route } from "@/lib/http";
import { enforceRateLimit, userKey } from "@/lib/rate-limit";
import { getCircleCapabilities } from "@/lib/circle/capabilities";
import { createWithdrawalRequest, publicWithdrawal } from "@/lib/circle/withdrawals";
import { circleWithdrawalSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/**
 * POST /api/circle/withdrawals — create a reserved withdrawal request.
 *
 * This does not submit a provider transaction. It reserves the customer's
 * balance and queues the request for admin approval and submission.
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

  const { withdrawal, duplicate } = await createWithdrawalRequest({
    user,
    asset: parsed.data.asset,
    network: parsed.data.network,
    address: parsed.data.address,
    amount: parsed.data.amount,
    idempotencyKey: suppliedKey,
  });

  return NextResponse.json(
    {
      ok: true,
      duplicate,
      withdrawal: publicWithdrawal(withdrawal),
      next: duplicate
        ? "This request was already received."
        : "Your request is reserved and awaits review before it is sent to the network.",
    },
    { status: duplicate ? 200 : 201 },
  );
});
