import { NextResponse } from "next/server";
import { getCapabilities } from "@/lib/capabilities";
import { requireUser } from "@/lib/auth";
import { ApiError, route } from "@/lib/http";
import { isNoahLive, noahApi } from "@/lib/noah";

export const dynamic = "force-dynamic";

/** GET /api/payouts/form?channelId=… → Noah GET /channels/{ChannelID}/form. */
export const GET = route(async (req: Request) => {
  const user = await requireUser();
  const channelId = new URL(req.url).searchParams.get("channelId");
  if (!channelId) throw new ApiError(400, "channelId is required");
  if (!isNoahLive() || !getCapabilities().payouts) {
    return NextResponse.json({
      available: false,
      schema: null,
      reason: "Recipient details aren't available on this account.",
    });
  }
  const res = await noahApi.channelForm(channelId, user.kycStatus === "verified" ? user.id : undefined);
  return NextResponse.json({ available: true, schema: res.FormSchema ?? null });
});
