import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { circleTransactions, circleWallets, transactions, withdrawalRequests } from "@/db/schema";
import { getCircleConfig } from "./config";
import { circleNetworks, networkByBlockchain } from "./catalog";
import { getWalletBalances, ensureCustomerWallet, listCustomerWallets, type CustomerWalletRecord } from "./wallets";
import { publicWithdrawal } from "./withdrawals";
import { ApiError } from "@/lib/http";

/**
 * Customer-facing Circle projections. Ownership is always resolved from the
 * authenticated DamFi user id; no caller-supplied provider id is accepted.
 */

export type CustomerWalletView = {
  network: string;
  label: string;
  blockchain: string;
  address: string;
  state: string;
  providerBalances: { asset: string; amount: string }[] | null;
  balanceError: string | null;
};

export type DepositAddressView = {
  network: string;
  label: string;
  blockchain: string;
  address: string;
};

export async function getCustomerWalletViews(userId: string): Promise<CustomerWalletView[]> {
  const config = getCircleConfig();
  const wallets = await listCustomerWallets(userId);
  return Promise.all(
    wallets.map(async (wallet) => {
      const network = networkByBlockchain(wallet.blockchain, config.environment);
      let providerBalances: CustomerWalletView["providerBalances"] = null;
      let balanceError: string | null = null;
      if (config.wallets.enabled) {
        try {
          const balances = await getWalletBalances(wallet.circleWalletId);
          providerBalances = balances
            .filter((row) => row.symbol === "USDC")
            .map((row) => ({ asset: "USDC", amount: row.amount }));
        } catch {
          balanceError = "The provider balance could not be read right now.";
        }
      }
      return {
        network: network?.id ?? wallet.blockchain,
        label: network?.label ?? wallet.blockchain,
        blockchain: wallet.blockchain,
        address: wallet.address,
        state: wallet.state,
        providerBalances,
        balanceError,
      };
    }),
  );
}

export async function getDepositAddress(userId: string, networkId: string): Promise<DepositAddressView> {
  const config = getCircleConfig();
  if (!config.wallets.enabled) {
    throw new ApiError(503, "Crypto receiving isn't available on this account.", "provider_unavailable");
  }
  const wallet = await ensureCustomerWallet(userId, networkId);
  const network = networkByBlockchain(wallet.blockchain, config.environment);
  if (!network) throw new ApiError(400, "Choose a supported network");
  return {
    network: network.id,
    label: network.label,
    blockchain: wallet.blockchain,
    address: wallet.address,
  };
}

export function supportedCircleRoutes() {
  const config = getCircleConfig();
  return circleNetworks().map((network) => ({
    id: network.id,
    label: network.label,
    blockchain: network.blockchain[config.environment],
    addressKind: network.addressKind,
    asset: "USDC",
  }));
}

export async function listCustomerDeposits(userId: string, limit = 50) {
  const rows = await db
    .select({
      circleTransactionId: circleTransactions.circleTransactionId,
      state: circleTransactions.state,
      blockchain: circleTransactions.blockchain,
      amount: circleTransactions.amount,
      txHash: circleTransactions.txHash,
      createDate: circleTransactions.firstSeenAt,
      transactionId: circleTransactions.transactionId,
      txStatus: transactions.status,
    })
    .from(circleTransactions)
    .leftJoin(transactions, eq(transactions.id, circleTransactions.transactionId))
    .where(and(eq(circleTransactions.userId, userId), eq(circleTransactions.transactionType, "INBOUND")))
    .orderBy(desc(circleTransactions.firstSeenAt))
    .limit(limit);

  return rows.map((row) => ({
    ...row,
    network: (() => {
      const config = getCircleConfig();
      return networkByBlockchain(row.blockchain, config.environment)?.id ?? row.blockchain;
    })(),
  }));
}

export async function listCustomerWithdrawals(userId: string, limit = 50) {
  const rows = await db
    .select()
    .from(withdrawalRequests)
    .where(eq(withdrawalRequests.userId, userId))
    .orderBy(desc(withdrawalRequests.requestedAt))
    .limit(limit);
  return rows.map(publicWithdrawal);
}

export type { CustomerWalletRecord };
