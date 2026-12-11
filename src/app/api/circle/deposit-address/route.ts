import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { ApiError, assertSameOrigin, readJson, route } from "@/lib/http";
import { enforceRateLimit, userKey } from "@/lib/rate-limit";
import { getCircleCapabilities } from "@/lib/circle/capabilities";
import { getDepositAddress } from "@/lib/circle/service";
import { circleDepositAddressSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/**
 * POST /api/circle/deposit-address { network }
 *
 * Returns the real Circle address for the authenticated customer, creating the
 * wallet on first use. No address is fabricated when Circle is unavailable.
 */
export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireUser();
  await enforceRateLimit(userKey(user.id, "circle-deposit-address"), 20, 60_000);

  const capabilities = getCircleCapabilities();
  if (!capabilities.deposits.available) {
    return NextResponse.json(
      { error: "Crypto receiving isn't available on this account.", code: "provider_unavailable" },
      { status: 503 },
    );
  }

  const parsed = circleDepositAddressSchema.safeParse(await readJson(req));
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Choose a supported network");

  const address = await getDepositAddress(user.id, parsed.data.network);
  return NextResponse.json({ item: address });
});
