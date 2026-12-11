import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { circleWallets, circleWalletSets } from "@/db/schema";
import { getCircleConfig, isCircleWalletMutationsEnabled } from "./config";
import { CircleError } from "./errors";
import { entitySecretCiphertext } from "./entity-secret";
import { uuidV5 } from "./ids";
import { walletsClient } from "./runtime";
import { circleNetworkById } from "./catalog";

/**
 * Circle Wallets lifecycle.
 *
 * Model: developer-controlled wallets (DamFi holds the keys) grouped in one
 * shared wallet set per environment. Each customer gets one wallet per
 * blockchain, tagged with their DamFi user id as `refId`. The database is the
 * ownership source of truth; a provider response alone never grants access.
 */

export type CircleWallet = {
  id: string;
  address: string;
  blockchain: string;
  walletSetId: string;
  custodyType?: string;
  accountType?: string;
  state?: string;
  refId?: string;
};

type WalletResponse = { data?: { wallets?: CircleWallet[] } };
type WalletSetResponse = { data?: { walletSet?: { id: string; name?: string } } };

function requireEntitySecret(): string {
  const secret = getCircleConfig().wallets.entitySecret;
  if (!secret) throw new CircleError("Circle entity secret is not configured", { status: 503, code: "circle_not_configured" });
  return secret;
}

/**
 * Resolve the environment's wallet set, creating it once if the operator has
 * not supplied CIRCLE_WALLET_SET_ID. The creation is idempotent at Circle and
 * at the database, so a retry after a timeout cannot create a second set.
 */
export async function ensureWalletSet(): Promise<{ id: string; circleWalletSetId: string }> {
  const config = getCircleConfig();
  const client = walletsClient();

  if (config.wallets.walletSetId) {
    const existing = await db
      .select()
      .from(circleWalletSets)
      .where(eq(circleWalletSets.circleWalletSetId, config.wallets.walletSetId))
      .limit(1);
    if (existing[0]) return { id: existing[0].id, circleWalletSetId: existing[0].circleWalletSetId };

    const response = await client.get<WalletSetResponse>(`/v1/w3s/walletSets/${config.wallets.walletSetId}`);
    const set = response.data?.walletSet;
    if (!set?.id) throw new CircleError("Configured Circle wallet set was not found", { status: 502, code: "circle_invalid_response" });
    const [row] = await db
      .insert(circleWalletSets)
      .values({
        environment: config.environment,
        circleWalletSetId: set.id,
        name: set.name ?? config.wallets.walletSetName,
      })
      .onConflictDoNothing({ target: circleWalletSets.environment })
      .returning();
    if (row) return { id: row.id, circleWalletSetId: row.circleWalletSetId };
    const [stored] = await db
      .select()
      .from(circleWalletSets)
      .where(eq(circleWalletSets.environment, config.environment))
      .limit(1);
    if (!stored) throw new CircleError("Wallet set could not be persisted", { status: 500, code: "circle_wallet_set_failed" });
    return { id: stored.id, circleWalletSetId: stored.circleWalletSetId };
  }

  const [stored] = await db
    .select()
    .from(circleWalletSets)
    .where(eq(circleWalletSets.environment, config.environment))
    .limit(1);
  if (stored) return { id: stored.id, circleWalletSetId: stored.circleWalletSetId };

  const ciphertext = await entitySecretCiphertext(client, requireEntitySecret());
  const response = await client.post<WalletSetResponse>("/v1/w3s/developer/walletSets", {
    body: {
      idempotencyKey: uuidV5(`damfi-wallet-set:${config.environment}:${config.wallets.walletSetName}`),
      entitySecretCiphertext: ciphertext,
      name: config.wallets.walletSetName,
    },
  });
  const set = response.data?.walletSet;
  if (!set?.id) throw new CircleError("Circle did not return a wallet set", { status: 502, code: "circle_invalid_response" });

  const [created] = await db
    .insert(circleWalletSets)
    .values({
      environment: config.environment,
      circleWalletSetId: set.id,
      name: set.name ?? config.wallets.walletSetName,
    })
    .onConflictDoNothing({ target: circleWalletSets.environment })
    .returning();
  if (created) return { id: created.id, circleWalletSetId: created.circleWalletSetId };

  const [raced] = await db
    .select()
    .from(circleWalletSets)
    .where(eq(circleWalletSets.environment, config.environment))
    .limit(1);
  if (!raced) throw new CircleError("Wallet set could not be persisted", { status: 500, code: "circle_wallet_set_failed" });
  return { id: raced.id, circleWalletSetId: raced.circleWalletSetId };
}

export type CustomerWalletRecord = typeof circleWallets.$inferSelect;

/**
 * Return the customer's wallet on a supported network, creating it through the
 * Circle API on first use. The API is only called after a database lookup, and
 * the returned wallet is verified against the requested chain and owner tag.
 */
export async function ensureCustomerWallet(userId: string, networkId: string): Promise<CustomerWalletRecord> {
  if (!isCircleWalletMutationsEnabled()) {
    throw new CircleError(
      "Wallet creation is locked until the read-only Circle sandbox verification passes",
      { status: 503, code: "circle_wallet_verification_required" },
    );
  }
  const network = circleNetworkById(networkId);
  if (!network) throw new CircleError("Unsupported Circle network", { status: 400, code: "circle_network_unsupported" });

  const config = getCircleConfig();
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
  if (existing) return existing;

  const set = await ensureWalletSet();
  const client = walletsClient();
  const ciphertext = await entitySecretCiphertext(client, requireEntitySecret());

  const response = await client.post<WalletResponse>("/v1/w3s/developer/wallets", {
    body: {
      idempotencyKey: uuidV5(`damfi-wallet:${config.environment}:${userId}:${blockchain}`),
      walletSetId: set.circleWalletSetId,
      blockchains: [blockchain],
      count: 1,
      accountType: network.addressKind === "evm" ? "SCA" : "EOA",
      metadata: [{ name: `DamFi ${userId}`, refId: userId }],
      entitySecretCiphertext: ciphertext,
    },
  });
  const wallet = response.data?.wallets?.[0];
  if (!wallet?.id || !wallet.address) {
    throw new CircleError("Circle did not return a wallet", { status: 502, code: "circle_invalid_response" });
  }
  if (wallet.blockchain !== blockchain) {
    throw new CircleError("Circle returned a wallet on a different blockchain", { status: 502, code: "circle_wallet_mismatch" });
  }
  if (wallet.refId && wallet.refId !== userId) {
    throw new CircleError("Circle returned a wallet owned by another reference", { status: 502, code: "circle_wallet_ownership" });
  }

  try {
    const [created] = await db
      .insert(circleWallets)
      .values({
        userId,
        purpose: "customer",
        walletSetId: set.id,
        circleWalletId: wallet.id,
        circleWalletSetId: wallet.walletSetId ?? set.circleWalletSetId,
        blockchain,
        address: wallet.address,
        accountType: wallet.accountType ?? "EOA",
        custodyType: wallet.custodyType ?? "DEVELOPER",
        state: wallet.state ?? "LIVE",
        refId: wallet.refId ?? userId,
      })
      .returning();
    return created;
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      const [raced] = await db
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
      if (raced) return raced;
    }
    throw error;
  }
}

export async function listCustomerWallets(userId: string): Promise<CustomerWalletRecord[]> {
  return db
    .select()
    .from(circleWallets)
    .where(and(eq(circleWallets.userId, userId), eq(circleWallets.purpose, "customer")))
    .orderBy(circleWallets.createdAt);
}

/** Ownership check used by every wallet-scoped endpoint. */
export async function getOwnedWallet(userId: string, walletRecordId: string): Promise<CustomerWalletRecord> {
  const [wallet] = await db
    .select()
    .from(circleWallets)
    .where(
      and(
        eq(circleWallets.id, walletRecordId),
        eq(circleWallets.userId, userId),
        eq(circleWallets.purpose, "customer"),
      ),
    )
    .limit(1);
  if (!wallet) throw new CircleError("Wallet not found", { status: 404, code: "circle_wallet_not_found" });
  return wallet;
}

export type WalletBalance = {
  tokenId: string;
  amount: string;
  blockchain: string | null;
  symbol: string | null;
  decimals: number | null;
};

/**
 * DamFi treasury wallets are controlled by the same entity secret but are not
 * owned by a customer. They provide withdrawal liquidity and are never shown
 * as a customer balance. Creating one is an explicit admin operation.
 */
export async function ensureTreasuryWallet(networkId: string): Promise<CustomerWalletRecord> {
  if (!isCircleWalletMutationsEnabled()) {
    throw new CircleError(
      "Treasury wallet creation is locked until the read-only Circle sandbox verification passes",
      { status: 503, code: "circle_wallet_verification_required" },
    );
  }
  const network = circleNetworkById(networkId);
  if (!network) throw new CircleError("Unsupported Circle network", { status: 400, code: "circle_network_unsupported" });
  const config = getCircleConfig();
  const blockchain = network.blockchain[config.environment];

  const [existing] = await db
    .select()
    .from(circleWallets)
    .where(and(eq(circleWallets.blockchain, blockchain), eq(circleWallets.purpose, "treasury")))
    .limit(1);
  if (existing) return existing;

  const set = await ensureWalletSet();
  const client = walletsClient();
  const ciphertext = await entitySecretCiphertext(client, requireEntitySecret());
  const response = await client.post<WalletResponse>("/v1/w3s/developer/wallets", {
    body: {
      idempotencyKey: uuidV5(`damfi-treasury-wallet:${config.environment}:${blockchain}`),
      walletSetId: set.circleWalletSetId,
      blockchains: [blockchain],
      count: 1,
      accountType: network.addressKind === "evm" ? "SCA" : "EOA",
      metadata: [{ name: `DamFi treasury ${blockchain}`, refId: "damfi-treasury" }],
      entitySecretCiphertext: ciphertext,
    },
  });
  const wallet = response.data?.wallets?.[0];
  if (!wallet?.id || !wallet.address || wallet.blockchain !== blockchain) {
    throw new CircleError("Circle did not return a treasury wallet", { status: 502, code: "circle_invalid_response" });
  }
  const [created] = await db
    .insert(circleWallets)
    .values({
      userId: null,
      purpose: "treasury",
      walletSetId: set.id,
      circleWalletId: wallet.id,
      circleWalletSetId: wallet.walletSetId ?? set.circleWalletSetId,
      blockchain,
      address: wallet.address,
      accountType: wallet.accountType ?? "EOA",
      custodyType: wallet.custodyType ?? "DEVELOPER",
      state: wallet.state ?? "LIVE",
      refId: wallet.refId ?? "damfi-treasury",
    })
    .returning();
  return created;
}

export async function listTreasuryWallets(): Promise<CustomerWalletRecord[]> {
  return db.select().from(circleWallets).where(eq(circleWallets.purpose, "treasury")).orderBy(circleWallets.createdAt);
}

export async function findTreasuryWallet(blockchain: string): Promise<CustomerWalletRecord | null> {
  const [wallet] = await db
    .select()
    .from(circleWallets)
    .where(and(eq(circleWallets.blockchain, blockchain), eq(circleWallets.purpose, "treasury")))
    .limit(1);
  return wallet ?? null;
}

export async function getWalletBalances(circleWalletId: string): Promise<WalletBalance[]> {
  const client = walletsClient();
  const response = await client.get<{
    data?: {
      tokenBalances?: {
        amount: string;
        token: { id: string; blockchain?: string; symbol?: string; decimals?: number };
      }[];
    };
  }>(`/v1/w3s/wallets/${circleWalletId}/balances`, { query: { pageSize: 50, includeAll: true } });
  return (response.data?.tokenBalances ?? []).map((row) => ({
    tokenId: row.token.id,
    amount: row.amount,
    blockchain: row.token.blockchain ?? null,
    symbol: row.token.symbol ?? null,
    decimals: row.token.decimals ?? null,
  }));
}

/**
 * Refresh a stored wallet from Circle. Used by reconciliation and admin views;
 * it never changes ownership.
 */
export async function getWalletFromProvider(circleWalletId: string): Promise<CircleWallet | null> {
  const client = walletsClient();
  const response = await client.get<{ data?: { wallet?: CircleWallet } }>(`/v1/w3s/wallets/${circleWalletId}`);
  return response.data?.wallet ?? null;
}
