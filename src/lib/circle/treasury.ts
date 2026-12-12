import crypto from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { circleTreasuries, circleWalletSets, circleWallets, withdrawalRequests } from "@/db/schema";
import type { Tx } from "@/lib/ledger";
import type { SessionUser } from "@/lib/auth";
import { parseDecimal, toDbFixed8 } from "@/lib/decimal";
import { ApiError } from "@/lib/http";
import { getCircleConfig, isCircleWalletMutationsEnabled } from "./config";
import { circleNetworkById, circleTokenId } from "./catalog";
import { getWalletBalances, getWalletFromProvider } from "./wallets";
import { walletsClient } from "./runtime";

export type TreasuryRow = typeof circleTreasuries.$inferSelect;

export const TREASURY_ACTIVE_STATUSES = [
  "awaiting_approval",
  "approved",
  "submitting",
  "submitted",
  "submission_uncertain",
] as const;

export type TreasuryLiquidity = {
  treasury: TreasuryRow;
  providerBalance: string;
  committed: string;
  available: string;
  withdrawable: boolean;
  reason: string | null;
};

export async function listTreasuryRegistry(): Promise<TreasuryRow[]> {
  return db.select().from(circleTreasuries).orderBy(asc(circleTreasuries.blockchain), asc(circleTreasuries.priority));
}

export async function resolveTreasury(
  environment: string,
  blockchain: string,
  asset: string,
): Promise<TreasuryRow | null> {
  const [row] = await db
    .select()
    .from(circleTreasuries)
    .where(
      and(
        eq(circleTreasuries.environment, environment),
        eq(circleTreasuries.blockchain, blockchain),
        eq(circleTreasuries.asset, asset),
        eq(circleTreasuries.status, "active"),
      ),
    )
    .orderBy(asc(circleTreasuries.priority), asc(circleTreasuries.createdAt))
    .limit(1);
  return row ?? null;
}

export async function getTreasuryExposure(treasuryId: string, tx: Tx | typeof db = db): Promise<bigint> {
  const [row] = await tx
    .select({ amount: sql<string>`coalesce(sum(${withdrawalRequests.amount}), 0)::text` })
    .from(withdrawalRequests)
    .where(
      and(
        eq(withdrawalRequests.treasuryId, treasuryId),
        sql`${withdrawalRequests.status} in ('awaiting_approval','approved','submitting','submitted','submission_uncertain')`,
      ),
    );
  return parseDecimal(row?.amount ?? "0");
}

export async function getTreasuryLiquidity(treasury: TreasuryRow): Promise<TreasuryLiquidity> {
  try {
    const balances = await getWalletBalances(treasury.circleWalletId);
    const token = balances.find((row) => row.tokenId === treasury.tokenId);
    const provider = token ? parseDecimal(token.amount) : 0n;
    const committed = await getTreasuryExposure(treasury.id);
    const available = provider > committed ? provider - committed : 0n;
    return {
      treasury,
      providerBalance: toDbFixed8(provider),
      committed: toDbFixed8(committed),
      available: toDbFixed8(available),
      withdrawable: treasury.status === "active" && available >= parseDecimal("1"),
      reason: treasury.status !== "active" ? "Treasury is not active." : available < parseDecimal("1") ? "Treasury liquidity is unavailable." : null,
    };
  } catch {
    return {
      treasury,
      providerBalance: "0",
      committed: "0",
      available: "0",
      withdrawable: false,
      reason: "Treasury balance is unavailable.",
    };
  }
}

/**
 * Serialize one treasury's capacity across all app instances, then re-check
 * actual provider balance and locally committed exposure. Must run inside the
 * same database transaction that creates the withdrawal.
 */
export async function assertTreasuryCapacity(
  tx: Tx,
  treasury: TreasuryRow,
  amount: bigint,
): Promise<{ providerBalance: bigint; committed: bigint; available: bigint }> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${treasury.id}))`);
  const balances = await getWalletBalances(treasury.circleWalletId);
  const token = balances.find((row) => row.tokenId === treasury.tokenId);
  const providerBalance = token ? parseDecimal(token.amount) : 0n;
  const committed = await getTreasuryExposure(treasury.id, tx);
  const available = providerBalance > committed ? providerBalance - committed : 0n;
  if (available < amount) {
    throw new ApiError(409, "Withdrawals on this network are temporarily unavailable.", "treasury_liquidity");
  }
  return { providerBalance, committed, available };
}

export type RegisterTreasuryInput = {
  actor: SessionUser;
  circleWalletId: string;
  blockchain: string;
  asset?: string;
  label?: string;
  priority?: number;
};

/**
 * Register an already-existing developer-controlled Circle wallet as treasury.
 * The provider is checked first; a customer-owned wallet is never accepted.
 */
export async function registerTreasury(input: RegisterTreasuryInput): Promise<TreasuryRow> {
  if (!isCircleWalletMutationsEnabled()) {
    throw new ApiError(503, "Treasury registration is locked until Circle wallet mutations are enabled.", "provider_unavailable");
  }
  const config = getCircleConfig();
  const asset = (input.asset ?? "USDC").toUpperCase();
  if (asset !== "USDC") throw new ApiError(400, "Only USDC treasury wallets are supported");
  const network = Object.values({
    Base: "Base", Ethereum: "Ethereum", Polygon: "Polygon", Solana: "Solana", Arbitrum: "Arbitrum", Optimism: "Optimism",
  }).map((id) => circleNetworkById(id)).find((n) => n && n.blockchain[config.environment] === input.blockchain);
  if (!network) throw new ApiError(400, "Unsupported treasury blockchain");
  const tokenId = circleTokenId(asset, network.id, config.environment);
  if (!tokenId) throw new ApiError(400, "This asset is not configured for the selected network");

  const provider = await getWalletFromProvider(input.circleWalletId);
  if (!provider) throw new ApiError(400, "Circle wallet was not found or is not accessible");
  if (provider.blockchain !== input.blockchain) throw new ApiError(400, "Circle wallet network does not match");
  if (!provider.address || (network.addressKind === "evm" && !/^0x[0-9a-f]{40}$/i.test(provider.address))) {
    throw new ApiError(400, "Circle wallet address is invalid");
  }
  if (provider.state && provider.state !== "LIVE") throw new ApiError(400, "Circle wallet is not live");
  if (provider.custodyType && provider.custodyType !== "DEVELOPER") {
    throw new ApiError(400, "Circle wallet is not developer-controlled");
  }

  const tokenResponse = await walletsClient().get<{ data?: { token?: { id?: string; blockchain?: string; symbol?: string } } }>(
    `/v1/w3s/tokens/${tokenId}`,
  );
  const token = tokenResponse.data?.token;
  if (!token?.id || token.blockchain !== input.blockchain || token.symbol !== asset) {
    throw new ApiError(400, "USDC token metadata does not match the selected network");
  }

  const [existingWallet] = await db.select().from(circleWallets).where(eq(circleWallets.circleWalletId, input.circleWalletId)).limit(1);
  if (existingWallet?.userId) throw new ApiError(409, "A customer wallet cannot be registered as treasury");
  if (existingWallet && existingWallet.purpose !== "treasury") throw new ApiError(409, "Wallet is not available for treasury use");

  let walletRecord = existingWallet;
  if (!walletRecord) {
    const [set] = await db
      .select()
      .from(circleWalletSets)
      .where(eq(circleWalletSets.circleWalletSetId, provider.walletSetId))
      .limit(1);
    if (!set) throw new ApiError(400, "Circle wallet set is not registered in DamFi");
    const [inserted] = await db
      .insert(circleWallets)
      .values({
        userId: null,
        purpose: "treasury",
        walletSetId: set.id,
        circleWalletId: provider.id,
        circleWalletSetId: provider.walletSetId,
        blockchain: provider.blockchain,
        address: provider.address,
        accountType: provider.accountType ?? "EOA",
        custodyType: provider.custodyType ?? "DEVELOPER",
        state: provider.state ?? "LIVE",
        refId: provider.refId ?? "damfi-treasury",
      })
      .returning();
    walletRecord = inserted;
  }

  const [inserted] = await db
    .insert(circleTreasuries)
    .values({
      environment: config.environment,
      blockchain: provider.blockchain,
      network: network.id,
      asset,
      tokenId,
      walletRecordId: walletRecord.id,
      circleWalletId: provider.id,
      address: provider.address,
      label: input.label?.trim().slice(0, 120) || `DamFi ${network.label} treasury`,
      status: "inactive",
      priority: Number.isInteger(input.priority) ? Math.max(0, Math.min(1000, input.priority!)) : 0,
      verifiedAt: new Date(),
      verifiedBy: input.actor.email,
      createdBy: input.actor.email,
    })
    .onConflictDoNothing({ target: circleTreasuries.walletRecordId })
    .returning();
  if (inserted) return inserted;
  const [existing] = await db.select().from(circleTreasuries).where(eq(circleTreasuries.walletRecordId, walletRecord.id)).limit(1);
  if (!existing) throw new ApiError(500, "Treasury registration failed");
  return existing;
}

export async function setTreasuryStatus(id: string, status: "active" | "inactive" | "restricted"): Promise<TreasuryRow> {
  const [row] = await db
    .update(circleTreasuries)
    .set({ status, updatedAt: new Date() })
    .where(eq(circleTreasuries.id, id))
    .returning();
  if (!row) throw new ApiError(404, "Treasury not found");
  return row;
}

/** Deterministic network availability for customer UI; no customer wallet is read. */
export async function getNetworkWithdrawalLiquidity(networkId: string, asset = "USDC") {
  const config = getCircleConfig();
  const network = circleNetworkById(networkId);
  if (!network) return { withdrawable: false, available: "0", reason: "Unsupported network." };
  const treasury = await resolveTreasury(config.environment, network.blockchain[config.environment], asset);
  if (!treasury) return { withdrawable: false, available: "0", reason: "Withdrawals on this network are temporarily unavailable." };
  const liquidity = await getTreasuryLiquidity(treasury);
  return {
    withdrawable: liquidity.withdrawable,
    available: liquidity.available,
    reason: liquidity.withdrawable ? null : "Withdrawals on this network are temporarily unavailable.",
  };
}
