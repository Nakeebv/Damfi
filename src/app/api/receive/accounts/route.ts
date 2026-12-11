import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { virtualAccounts } from "@/db/schema";
import { requireKyc, requireUser } from "@/lib/auth";
import { ApiError, readJson, route } from "@/lib/http";
import { getCapabilities } from "@/lib/capabilities";
import { isNoahLive, noahApi, noahCrypto, noahNetwork } from "@/lib/noah";
import { publicAccount } from "@/lib/accounts";
import { getProviderConfig } from "@/lib/env";
import { receivingPolicy, receivingPolicies } from "@/lib/receiving";
import { enforceRateLimit, userKey } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const user = await requireUser();
  const items = await db
    .select()
    .from(virtualAccounts)
    .where(and(eq(virtualAccounts.userId, user.id), eq(virtualAccounts.demo, "false")));
  return NextResponse.json({
    items: items.map(publicAccount),
    available: getCapabilities().receiving,
    policies: receivingPolicies(user.country),
    country: user.country,
  });
});

const PROVIDER_OFF = "Receiving accounts aren't available on this account. Contact support if you believe this is a mistake.";

/**
 * POST /api/receive/accounts { currency: "USD" | "EUR" }
 *
 * Live → Noah POST /workflows/bank-deposit-to-onchain-address, which returns a
 * dedicated virtual bank account in the customer's name. Nothing is fabricated
 * when the provider is absent.
 */
export const POST = route(async (req: Request) => {
  const user = await requireUser();
  await enforceRateLimit(userKey(user.id, "receive-create"), 5, 60_000);
  const body = await readJson(req);
  const currency = body.currency === "EUR" ? "EUR" : "USD";

  if (!isNoahLive()) {
    return NextResponse.json(
      { error: PROVIDER_OFF, code: "provider_unavailable" },
      { status: 503 },
    );
  }

  // Do not make a provider request Noah will refuse, and do not repeatedly retry
  // an ineligible country/rail request. The provider remains authoritative.
  const policy = receivingPolicy(user.country, currency);
  if (!policy.available) {
    return NextResponse.json(
      { error: policy.reason ?? "Receiving isn't available for your country.", code: policy.code ?? "provider_policy_restricted" },
      { status: 422 },
    );
  }
  requireKyc(user);

  const [existing] = await db
    .select()
    .from(virtualAccounts)
    .where(and(eq(virtualAccounts.userId, user.id), eq(virtualAccounts.currency, currency)))
    .limit(1);
  if (existing) return NextResponse.json({ item: publicAccount(existing) });

  const provider = getProviderConfig();
  const address = provider.settlementAddress;
  if (!address) {
    console.error("[receive] NOAH_SETTLEMENT_ADDRESS is not configured");
    throw new ApiError(503, "Receiving is temporarily unavailable. Contact support if it continues.");
  }

  const feePct = provider.depositFeePct;
  const rails = currency === "USD" ? ["BankAch", "BankFedwire", "BankSwift"] : ["BankSepa"];
  const res = await noahApi.bankDepositWorkflow({
    CustomerID: user.id,
    FiatCurrency: currency,
    CryptoCurrency: noahCrypto(currency === "USD" ? "USDC" : "EURC"),
    Network: noahNetwork(provider.depositNetwork),
    DestinationAddress: { Address: address },
    ...(feePct !== null ? { BusinessFees: Object.fromEntries(rails.map((r) => [r, { FeePct: String(feePct) }])) } : {}),
  });

  const a = res.BankAddress;
  const [row] = await db
    .insert(virtualAccounts)
    .values({
      userId: user.id,
      currency,
      rail: res.PaymentMethodType,
      accountNumber: res.AccountNumber,
      bankCode: res.BankCode,
      bankName: res.BankName,
      holderName: res.AccountHolderName ?? user.fullName,
      bankAddress: a ? [a.Street, a.City, a.State, a.PostCode, a.Country].filter(Boolean).join(", ") : null,
      paymentMethodId: res.PaymentMethodID,
      noahVirtualAccountId: res.VirtualAccountID,
      related: (res.RelatedPaymentMethods ?? []).map((r) => ({
        rail: r.PaymentMethodType,
        accountNumber: r.Details?.AccountNumber,
        bankCode: r.Details?.BankCode,
      })),
    })
    .returning();
  return NextResponse.json({ item: publicAccount(row) });
});