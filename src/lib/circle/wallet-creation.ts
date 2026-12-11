import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { circleWalletCreationRequests, circleWallets } from "@/db/schema";
import { CircleError } from "./errors";
import { getCircleConfig, isCircleWalletMutationsEnabled } from "./config";
import { circleNetworkById } from "./catalog";
import { uuidV5 } from "./ids";
import { ensureCustomerWallet, type CustomerWalletRecord } from "./wallets";

/**
 * Customer wallet creation with a persisted attempt lifecycle.
 *
 * A pending attempt is written before the provider call. A successful wallet
 * is persisted by ensureCustomerWallet; a failed call records a sanitized error
 * so the dashboard and admin can show it. The unique (user, blockchain) index
 * and deterministic provider idempotency key prevent duplicate wallets.
 */

export type WalletCreationStatus = "pending" | "succeeded" | "failed";

export type WalletCreationView = {
  network: string;
  label: string;
  blockchain: string;
  status: WalletCreationStatus;
  errorCode: string | null;
  errorDetail: string | null;
  requestedAt: string;
  updatedAt: string;
};

function view(row: typeof circleWalletCreationRequests.$inferSelect): WalletCreationView {
  return {
    network: row.network,
    label: circleNetworkById(row.network)?.label ?? row.network,
    blockchain: row.blockchain,
    status: row.status as WalletCreationStatus,
    errorCode: row.errorCode,
    errorDetail: row.errorDetail,
    requestedAt: row.requestedAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function safeError(error: unknown): { code: string; detail: string } {
  if (error instanceof CircleError) {
    const detail = error.message.length > 300 ? `${error.message.slice(0, 300)}…` : error.message;
    return { code: error.code, detail };
  }
  return { code: "wallet_creation_failed", detail: "The wallet provider did not complete the request." };
}

export async function requestCustomerWallet(
  userId: string,
  networkId: string,
): Promise<{ wallet: CustomerWalletRecord; attempt: WalletCreationView }> {
  const config = getCircleConfig();
  if (!isCircleWalletMutationsEnabled()) {
    throw new CircleError(
      "Wallet creation is locked until the read-only Circle sandbox verification passes",
      { status: 503, code: "circle_wallet_verification_required" },
    );
  }

  const network = circleNetworkById(networkId);
  if (!network) throw new CircleError("Unsupported Circle network", { status: 400, code: "circle_network_unsupported" });
  const blockchain = network.blockchain[config.environment];

  const [existing] = await db
    .select()
    .from(circleWallets)
    .where(
      and(
        eq(circleWallets.userId, userId),
        eq(circleWallets.blockchain, blockchain),
        eq(circleWallets.purpose, "customer"),
      ),
    )
    .limit(1);

  if (existing) {
    const [attempt] = await db
      .insert(circleWalletCreationRequests)
      .values({
        userId,
        network: network.id,
        blockchain,
        status: "succeeded",
        idempotencyKey: uuidV5(`damfi-wallet-attempt:${config.environment}:${userId}:${blockchain}`),
        circleWalletId: existing.circleWalletId,
        address: existing.address,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [circleWalletCreationRequests.userId, circleWalletCreationRequests.blockchain],
        set: {
          status: "succeeded",
          circleWalletId: existing.circleWalletId,
          address: existing.address,
          errorCode: null,
          errorDetail: null,
          updatedAt: new Date(),
        },
      })
      .returning();
    return { wallet: existing, attempt: view(attempt) };
  }

  const idempotencyKey = uuidV5(`damfi-wallet-attempt:${config.environment}:${userId}:${blockchain}`);
  await db
    .insert(circleWalletCreationRequests)
    .values({
      userId,
      network: network.id,
      blockchain,
      status: "pending",
      idempotencyKey,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [circleWalletCreationRequests.userId, circleWalletCreationRequests.blockchain],
      set: { status: "pending", network: network.id, errorCode: null, errorDetail: null, updatedAt: new Date() },
    });

  try {
    const wallet = await ensureCustomerWallet(userId, network.id);
    const [attempt] = await db
      .update(circleWalletCreationRequests)
      .set({
        status: "succeeded",
        circleWalletId: wallet.circleWalletId,
        address: wallet.address,
        errorCode: null,
        errorDetail: null,
        updatedAt: new Date(),
      })
      .where(and(eq(circleWalletCreationRequests.userId, userId), eq(circleWalletCreationRequests.blockchain, blockchain)))
      .returning();
    return { wallet, attempt: view(attempt) };
  } catch (error) {
    // A definitive provider rejection is a failed attempt. An unknown/timeout
    // outcome is also recorded as failed for visibility, but the deterministic
    // idempotency key means a retry cannot create a second wallet.
    const { code, detail } = safeError(error);
    const [attempt] = await db
      .update(circleWalletCreationRequests)
      .set({ status: "failed", errorCode: code, errorDetail: detail, updatedAt: new Date() })
      .where(and(eq(circleWalletCreationRequests.userId, userId), eq(circleWalletCreationRequests.blockchain, blockchain)))
      .returning();
    void attempt;
    throw error;
  }
}

export async function listWalletCreationRequests(userId: string): Promise<WalletCreationView[]> {
  const rows = await db
    .select()
    .from(circleWalletCreationRequests)
    .where(eq(circleWalletCreationRequests.userId, userId))
    .orderBy(asc(circleWalletCreationRequests.requestedAt));
  return rows.map(view);
}
