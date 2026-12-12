import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { ApiError, readJson, route } from "@/lib/http";
import { getCircleCapabilities } from "@/lib/circle/capabilities";
import { quoteWithdrawal } from "@/lib/circle/withdrawals";
import { enforceRateLimit, userKey } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** POST /api/circle/withdrawals/quote — exact fee and limits before review. */
export const POST = route(async (req: Request) => {
  const user = await requireUser();
  await enforceRateLimit(userKey(user.id, "circle-withdraw-quote"), 60, 60_000);
  if (!getCircleCapabilities().withdrawals.available) {
    return NextResponse.json({ error: "Crypto withdrawals aren't available on this account.", code: "provider_unavailable" }, { status: 503 });
  }
  const body = await readJson(req);
  const asset = typeof body.asset === "string" ? body.asset : "USDC";
  const network = typeof body.network === "string" ? body.network : "";
  const amount = typeof body.amount === "string" ? body.amount : String(body.amount ?? "");
  const address = typeof body.address === "string" ? body.address : undefined;
  if (!network || !amount) throw new ApiError(400, "Choose a network and enter an amount");

  const quote = await quoteWithdrawal({ userId: user.id, asset, network, amount, address });
  return NextResponse.json({ quote });
});
