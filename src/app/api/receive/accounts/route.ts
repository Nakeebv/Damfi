import { NextResponse } from "next/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { transactions, virtualAccounts } from "@/db/schema";
import { requireKyc, requireUser } from "@/lib/auth";
import { ApiError, assertSameOrigin, readJson, route } from "@/lib/http";
import { getCapabilities } from "@/lib/capabilities";
import { isNoahLive, noahApi, noahCrypto, noahNetwork } from "@/lib/noah";
import { publicAccount } from "@/lib/accounts";
import { getNoahConfig } from "@/lib/noah/config";
import { receivingPolicy, receivingPolicies } from "@/lib/receiving";
import { enforceRateLimit, userKey } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const user = await requireUser();
  const [items, fiatTransactions] = await Promise.all([
    db
      .select()
      .from(virtualAccounts)
      .where(and(eq(virtualAccounts.userId, user.id), eq(virtualAccounts.demo, "false"))),
    db
      .select()
      .from(transactions)
      .where(and(eq(transactions.userId, user.id), inArray(transactions.asset, ["USD", "EUR"]), eq(transactions.kind, "deposit")))
      .orderBy(desc(transactions.createdAt))
      .limit(50),
  ]);
  return NextResponse.json({
    items: items.map(publicAccount),
    deposits: fiatTransactions.map((row) => ({
      id: row.id,
      asset: row.asset,
      amount: row.amount,
      status: row.status,
      title: row.title,
      counterparty: row.counterparty,
      provider: row.provider,
      providerRef: row.noahRef,
      createdAt: row.createdAt,
    })),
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
  assertSameOrigin(req);
  const user = await requireUser();
  await enforceRateLimit(userKey(user.id, "receive-create"), 5, 60_000);
  const body = await readJson(req);
  if (body.currency !== "USD" && body.currency !== "EUR") {
    throw new ApiError(400, "Only USD and EUR fiat accounts can be requested.");
  }
  const currency = body.currency;

  if (!isNoahLive() || !getCapabilities().receiving) {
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

  const provider = getNoahConfig();
  const address = provider.settlementAddress;
  if (!provider.settlementAddressUsable || !address) {
    console.error("[receive] NOAH_SETTLEMENT_ADDRESS is missing or is a placeholder");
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
  let row: typeof virtualAccounts.$inferSelect | undefined;
  try {
    [row] = await db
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
        provider: "noah",
        status: "active",
        lastSyncedAt: new Date(),
        related: (res.RelatedPaymentMethods ?? []).map((r) => ({
          rail: r.PaymentMethodType,
          accountNumber: r.Details?.AccountNumber,
          bankCode: r.Details?.BankCode,
        })),
      })
      .onConflictDoNothing()
      .returning();
  } catch (error) {
    if ((error as { code?: string }).code !== "23505") throw error;
  }
  if (!row) {
    const [raced] = await db
      .select()
      .from(virtualAccounts)
      .where(and(eq(virtualAccounts.userId, user.id), eq(virtualAccounts.currency, currency)))
      .limit(1);
    if (!raced) throw new ApiError(409, "The fiat account could not be stored. Contact support.");
    row = raced;
  }
  return NextResponse.json({ item: publicAccount(row) });
});
