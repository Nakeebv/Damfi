import { NextResponse } from "next/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { transactions, virtualAccounts } from "@/db/schema";
import { publicUser, requireUser } from "@/lib/auth";
import { route } from "@/lib/http";
import { getCustomerBalanceSnapshot } from "@/lib/customer-balances";
import { getRates } from "@/lib/rates";
import { getCapabilities } from "@/lib/capabilities";
import { ASSET_CODES, type AssetCode } from "@/lib/assets";
import { publicAccount } from "@/lib/accounts";
import { receivingPolicies } from "@/lib/receiving";
import { CRYPTO_ASSETS } from "@/lib/crypto-catalogue";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const user = await requireUser();
  const [market, accounts, recent] = await Promise.all([
    getRates(),
    db
      .select()
      .from(virtualAccounts)
      .where(and(eq(virtualAccounts.userId, user.id), eq(virtualAccounts.demo, "false"))),
    db
      .select()
      .from(transactions)
      .where(and(eq(transactions.userId, user.id), sql`coalesce(${transactions.meta}->>'sandbox', 'false') <> 'true'`))
      .orderBy(desc(transactions.createdAt))
      .limit(8),
  ]);

  const snapshot = await getCustomerBalanceSnapshot(user.id, market.rates);
  const cryptoBalances = Object.fromEntries(CRYPTO_ASSETS.map((asset) => [asset.code, snapshot.ledger[asset.code as AssetCode] ?? 0]));

  return NextResponse.json({
    user: publicUser(user),
    capabilities: getCapabilities(),
    receivingPolicies: receivingPolicies(user.country),
    market,
    totalUsd: snapshot.totalUsd,
    availableTotalUsd: snapshot.availableUsd,
    balances: snapshot.available,
    ledgerBalances: snapshot.ledger,
    reservedBalances: snapshot.reserved,
    balanceSource: snapshot.source,
    cryptoBalances,
    accounts: accounts.map(publicAccount),
    recent,
  });
});
