import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { route } from "@/lib/http";
import { getCapabilities, UNAVAILABLE_MESSAGE } from "@/lib/capabilities";

/**
 * POST /api/swap
 *
 * Conversion is deliberately unavailable. Reference prices from a public feed
 * are display-only; executing a ledger movement against them would invent a
 * rate the customer never agreed to. The route stays in place so a dealing
 * provider can be wired without changing the client contract.
 */
export const POST = route(async () => {
  await requireUser();
  const caps = getCapabilities();
  if (!caps.conversion) {
    return NextResponse.json(
      { error: UNAVAILABLE_MESSAGE, code: "conversion_unavailable" },
      { status: 501 },
    );
  }
  return NextResponse.json({ error: UNAVAILABLE_MESSAGE, code: "conversion_unavailable" }, { status: 501 });
});