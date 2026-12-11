import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { balances, transactions } from "@/db/schema";
import { ASSET_CODES, type AssetCode } from "./assets";
import { ApiError } from "./http";
import { parseDecimal, toDbFixed8 } from "./decimal";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export const dec = (n: number) => n.toFixed(8);

/** Exact numeric(30,8) string for a decimal value; never a float artifact. */
export const dbAmount = (value: number | string) =>
  typeof value === "string" ? toDbFixed8(parseDecimal(value)) : toDbFixed8(parseDecimal(String(value)));

export async function getBalances(userId: string): Promise<Record<AssetCode, number>> {
  const rows = await db.select().from(balances).where(eq(balances.userId, userId));
  const out = Object.fromEntries(ASSET_CODES.map((a) => [a, 0])) as Record<AssetCode, number>;
  for (const r of rows) if (r.asset in out) out[r.asset as AssetCode] = Number(r.amount);
  return out;
}

export async function credit(tx: Tx, userId: string, asset: AssetCode, amount: number | string) {
  const value = dbAmount(amount);
  await tx
    .insert(balances)
    .values({ userId, asset, amount: value })
    .onConflictDoUpdate({
      target: [balances.userId, balances.asset],
      set: { amount: sql`${balances.amount} + ${value}::numeric` },
    });
}

export async function debit(tx: Tx, userId: string, asset: AssetCode, amount: number | string) {
  const value = dbAmount(amount);
  const rows = await tx
    .update(balances)
    .set({ amount: sql`${balances.amount} - ${value}::numeric` })
    .where(and(eq(balances.userId, userId), eq(balances.asset, asset), gte(balances.amount, value)))
    .returning({ amount: balances.amount });
  if (!rows.length) throw new ApiError(400, `Insufficient ${asset} balance`);
}

export async function record(tx: Tx, values: typeof transactions.$inferInsert) {
  const [row] = await tx.insert(transactions).values(values).returning();
  return row;
}
