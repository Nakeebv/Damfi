import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { route } from "@/lib/http";
import { isNoahLive, noahApi } from "@/lib/noah";

export const dynamic = "force-dynamic";

/** GET /api/payouts/countries → Noah GET /channels/sell/countries. */
export const GET = route(async () => {
  const user = await requireUser();
  if (!isNoahLive()) {
    return NextResponse.json({
      available: false,
      countries: {},
      reason: "Payout destinations aren't available on this account.",
    });
  }
  const countries = await noahApi.sellCountries(user.kycStatus === "verified" ? user.id : undefined);
  return NextResponse.json({ available: true, countries });
});
