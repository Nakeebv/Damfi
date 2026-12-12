import { NextResponse } from "next/server";
import { getCapabilities } from "@/lib/capabilities";
import { db } from "@/db";
import { providerQuotes } from "@/db/schema";
import { requireKyc, requireUser } from "@/lib/auth";
import { ApiError, assertSameOrigin, readJson, route } from "@/lib/http";
import { isNoahLive, noahApi, noahCrypto } from "@/lib/noah";
import { firstIssue, payoutSchema } from "@/lib/validation";
import { enforceRateLimit, userKey } from "@/lib/rate-limit";

/**
 * POST /api/payouts/prepare → Noah POST /transactions/sell/prepare.
 *
 * Contract corrected against the current OpenAPI:
 * - exactly one of FiatAmount/CryptoAmount
 * - Quoted:true requests a fixed-rate SellQuote (SignedQuote + Expiry)
 * - NextStep/FormSessionID are returned rather than assumed complete
 */
export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireUser();
  await enforceRateLimit(userKey(user.id, "payout-prepare"), 20, 60_000);

  if (!isNoahLive() || !getCapabilities().payouts) {
    return NextResponse.json(
      { error: "Payouts aren't available on this account.", code: "provider_unavailable" },
      { status: 503 },
    );
  }
  requireKyc(user);

  const parsed = payoutSchema.safeParse(await readJson(req));
  if (!parsed.success) throw new ApiError(400, firstIssue(parsed.error));
  const body = parsed.data;
  if (!body.channelId) throw new ApiError(400, "channelId is required");

  const amount = body.cryptoAmount
    ? { CryptoAmount: String(body.cryptoAmount) }
    : { FiatAmount: String(body.fiatAmount) };

  const r = await noahApi.prepareSell({
    ChannelID: body.channelId,
    CryptoCurrency: noahCrypto("USDC"),
    CustomerID: user.id,
    ...amount,
    Quoted: body.quoted !== false,
    ...(body.paymentMethodId ? { PaymentMethodID: body.paymentMethodId } : {}),
    ...(body.formSessionId ? { FormSessionID: body.formSessionId } : {}),
    ...(body.form && Object.keys(body.form).length ? { Form: body.form } : {}),
  });

  let persistedQuote: { id: string; expiry: string } | null = null;
  if (r.Quote?.SignedQuote && r.Quote?.Expiry) {
    const expiry = new Date(r.Quote.Expiry);
    if (Number.isNaN(expiry.getTime())) throw new ApiError(502, "Provider returned an invalid quote expiry.");
    const [row] = await db
      .insert(providerQuotes)
      .values({
        userId: user.id,
        channelId: body.channelId,
        formSessionId: String(r.FormSessionID),
        paymentMethodId: r.PaymentMethodID ?? body.paymentMethodId ?? null,
        cryptoCurrency: String(r.CryptoCurrency ?? noahCrypto("USDC")),
        cryptoAmount: r.CryptoAmountEstimate != null ? String(r.CryptoAmountEstimate) : null,
        fiatCurrency: r.FiatCurrency ?? null,
        fiatAmount: r.FiatAmount ?? null,
        rate: r.Rate != null ? String(r.Rate) : null,
        totalFee: r.TotalFee != null ? String(r.TotalFee) : null,
        breakdown: r.Breakdown ?? null,
        signedQuote: String(r.Quote.SignedQuote),
        expiry,
      })
      .returning({ id: providerQuotes.id, expiry: providerQuotes.expiry });
    persistedQuote = { id: row.id, expiry: row.expiry.toISOString() };
  }

  return NextResponse.json({
    formSessionId: r.FormSessionID ?? null,
    paymentMethodId: r.PaymentMethodID ?? null,
    totalFee: r.TotalFee != null ? Number(r.TotalFee) : null,
    cryptoEstimate: r.CryptoAmountEstimate != null ? Number(r.CryptoAmountEstimate) : null,
    cryptoAuthorized: r.CryptoAuthorizedAmount != null ? Number(r.CryptoAuthorizedAmount) : null,
    rate: r.Rate != null ? Number(r.Rate) : null,
    fiatAmount: r.FiatAmount ?? null,
    fiatCurrency: r.FiatCurrency ?? null,
    cryptoCurrency: r.CryptoCurrency ?? null,
    breakdown: r.Breakdown ?? null,
    nextStep: r.NextStep ?? null,
    quote: persistedQuote
      ? {
          id: persistedQuote.id,
          expiresAt: persistedQuote.expiry,
        }
      : null,
    formSchema: r.FormSchema ?? null,
  });
});
