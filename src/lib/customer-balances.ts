import { and, eq, like, sql } from "drizzle-orm";
import { db } from "@/db";
import { journalEntries, ledgerAccounts } from "@/db/schema";
import { ASSET_CODES, type AssetCode } from "@/lib/assets";
import type { Rates } from "@/lib/rates";

export type BalanceRow = { available: number; reserved: number; ledger: number };

export type CustomerBalanceSnapshot = {
  available: Record<AssetCode, number>;
  reserved: Record<AssetCode, number>;
  ledger: Record<AssetCode, number>;
  totalUsd: number | null;
  availableUsd: number | null;
  source: "ledger";
};

/**
 * One authoritative customer balance calculation. It reads posted customer
 * liability accounts: available and reserved. No provider/wallet balance is
 * included.
 */
export async function getCustomerBalanceSnapshot(userId: string, rates: Rates["rates"]): Promise<CustomerBalanceSnapshot> {
  const rows = await db
    .select({
      code: ledgerAccounts.code,
      currency: ledgerAccounts.currency,
      amount: sql<string>`coalesce(sum(${journalEntries.credit} - ${journalEntries.debit}), 0)::text`,
    })
    .from(ledgerAccounts)
    .leftJoin(journalEntries, eq(journalEntries.accountId, ledgerAccounts.id))
    .where(and(eq(ledgerAccounts.ownerUserId, userId), like(ledgerAccounts.code, `customer:${userId}:%`)))
    .groupBy(ledgerAccounts.code, ledgerAccounts.currency);

  const available = Object.fromEntries(ASSET_CODES.map((asset) => [asset, 0])) as Record<AssetCode, number>;
  const reserved = Object.fromEntries(ASSET_CODES.map((asset) => [asset, 0])) as Record<AssetCode, number>;
  for (const row of rows) {
    const suffix = row.code.endsWith(":reserved") ? "reserved" : row.code.endsWith(":available") ? "available" : null;
    if (!suffix || !(row.currency in available)) continue;
    const asset = row.currency as AssetCode;
    const value = Number(row.amount);
    if (!Number.isFinite(value)) continue;
    if (suffix === "reserved") reserved[asset] += value;
    else available[asset] += value;
  }

  const ledger = Object.fromEntries(
    ASSET_CODES.map((asset) => [asset, Number((available[asset] + reserved[asset]).toFixed(8))]),
  ) as Record<AssetCode, number>;

  const convert = (values: Record<AssetCode, number>) => {
    if (!rates) return values.USD > 0 || ASSET_CODES.every((asset) => asset === "USD" || values[asset] === 0) ? values.USD : null;
    return ASSET_CODES.reduce((sum, asset) => sum + values[asset] * (rates[asset] ?? 0), 0);
  };

  return {
    available,
    reserved,
    ledger,
    totalUsd: convert(ledger),
    availableUsd: convert(available),
    source: "ledger",
  };
}
