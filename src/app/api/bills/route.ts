import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { route } from "@/lib/http";
import { UNAVAILABLE_MESSAGE } from "@/lib/capabilities";

/**
 * POST /api/bills
 *
 * Noah does not settle bills. No biller is exposed and no balance is debited
 * until a bill-payment adapter is configured and can return an authoritative
 * settlement reference. A provider adapter can be added behind this route
 * without changing the client contract.
 */
export const POST = route(async () => {
  await requireUser();
  return NextResponse.json({ error: UNAVAILABLE_MESSAGE, code: "bills_unavailable" }, { status: 501 });
});