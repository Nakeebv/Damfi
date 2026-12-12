import { NextResponse } from "next/server";
import { getCapabilities } from "@/lib/capabilities";
import { requireUser } from "@/lib/auth";
import { ApiError, route } from "@/lib/http";
import { isNoahLive, noahApi, noahCrypto } from "@/lib/noah";

export const dynamic = "force-dynamic";

const REASON = "Payout destinations aren't available on this account.";

/**
 * GET /api/payouts/channels?country=NG&currency=NGN
 * → Noah GET /channels/sell. Channel IDs are dynamic and never hardcoded.
 */
export const GET = route(async (req: Request) => {
  const user = await requireUser();
  if (!isNoahLive() || !getCapabilities().payouts) {
    return NextResponse.json({ available: false, items: [], reason: REASON });
  }
  const sp = new URL(req.url).searchParams;
  const country = sp.get("country") ?? "";
  const currency = sp.get("currency") ?? "";
  const amount = sp.get("amount") ?? "";
  if (!country || !currency) throw new ApiError(400, "country and currency are required");

  const res = await noahApi.sellChannels({
    Country: country,
    FiatCurrency: currency,
    CryptoCurrency: noahCrypto("USDC"),
    FiatAmount: amount || undefined,
    CustomerID: user.kycStatus === "verified" ? user.id : undefined,
  });
  return NextResponse.json({
    available: true,
    items: res.Items.map((it) => ({
      id: it.ID,
      method: it.PaymentMethodType,
      currency: it.FiatCurrency,
      country: it.Country,
      rate: Number(it.Rate),
      feePct: Number(it.FeeConfig?.Percentage ?? 0),
      feeFixed: Number(it.FeeConfig?.Fixed ?? 0),
      totalFee: it.Calculated?.TotalFee ? Number(it.Calculated.TotalFee) : null,
      min: Number(it.Limits?.MinLimit ?? 0),
      max: it.Limits?.MaxLimit ? Number(it.Limits.MaxLimit) : null,
      paymentMethods: it.PaymentMethods ?? [],
    })),
  });
});
