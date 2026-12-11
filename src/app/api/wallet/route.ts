import { NextResponse } from "next/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { balances, transactions, virtualAccounts } from "@/db/schema";
import { publicUser, requireUser } from "@/lib/auth";
import { route } from "@/lib/http";
import { getBalances } from "@/lib/ledger";
import { getRates } from "@/lib/rates";
import { getCapabilities } from "@/lib/capabilities";
import { ASSET_CODES } from "@/lib/assets";
import { publicAccount } from "@/lib/accounts";
import { receivingPolicies } from "@/lib/receiving";
import { CRYPTO_ASSETS } from "@/lib/crypto-catalogue";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const user = await requireUser();
  const [bal, market, ledgerBalances, accounts, recent] = await Promise.all([
    getBalances(user.id),
    getRates(),
    db.select({ asset: balances.asset, amount: balances.amount }).from(balances).where(eq(balances.userId, user.id)),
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

  const rates = market.rates;
  const held = ASSET_CODES.filter((a) => bal[a] > 0);
  const cryptoBalances = Object.fromEntries(
    CRYPTO_ASSETS.map((asset) => [
      asset.code,
      Number(ledgerBalances.find((row) => row.asset === asset.code)?.amount ?? 0),
    ]),
  );
  const totalUsd =
    rates === null
      ? held.every((a) => a === "USD")
        ? bal.USD
        : null
      : ASSET_CODES.reduce((sum, a) => sum + bal[a] * (rates[a] ?? 0), 0);

  return NextResponse.json({
    user: publicUser(user),
    capabilities: getCapabilities(),
    receivingPolicies: receivingPolicies(user.country),
    market,
    totalUsd,
    balances: bal,
    cryptoBalances,
    accounts: accounts.map(publicAccount),
    recent,
  });
});
