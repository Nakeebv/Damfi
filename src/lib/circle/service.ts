import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { circleTransactions, circleWallets, transactions, withdrawalRequests } from "@/db/schema";
import { getCircleCapabilities, } from "./capabilities";
import { getCircleConfig } from "./config";
import { circleNetworks, networkByBlockchain } from "./catalog";
import { getWalletBalances, listCustomerWallets, type CustomerWalletRecord } from "./wallets";
import { listWalletCreationRequests, type WalletCreationView } from "./wallet-creation";
import { publicWithdrawal } from "./withdrawals";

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
  asset: "USDC";
  providerBalances: { asset: string; amount: string }[] | null;
  balanceError: string | null;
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
        asset: "USDC",
        providerBalances,
        balanceError,
      };
    }),
  );
}

/** Customer-safe creation gate for the dashboard. */
export function walletCreationGate() {
  const capabilities = getCircleCapabilities();
  return {
    available: capabilities.walletMutations.available,
    reason: capabilities.walletMutations.reason,
    readonlyVerified: getCircleConfig().wallets.readonlyVerificationPassed,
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
      chainState: circleTransactions.chainState,
      chainBlockNumber: circleTransactions.chainBlockNumber,
      chainConfirmations: circleTransactions.chainConfirmations,
      chainRequiredConfirmations: circleTransactions.chainRequiredConfirmations,
      chainFinalized: circleTransactions.chainFinalized,
      chainCommitment: circleTransactions.chainCommitment,
      chainSlot: circleTransactions.chainSlot,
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

export async function listCustomerCreationRequests(userId: string): Promise<WalletCreationView[]> {
  return listWalletCreationRequests(userId);
}

export async function listCustomerWithdrawals(userId: string, limit = 50) {
  const rows = await db
    .select({
      request: withdrawalRequests,
      providerState: circleTransactions.state,
      txHash: circleTransactions.txHash,
      networkFee: circleTransactions.networkFee,
      chainState: circleTransactions.chainState,
      chainBlockNumber: circleTransactions.chainBlockNumber,
      chainConfirmations: circleTransactions.chainConfirmations,
      chainRequiredConfirmations: circleTransactions.chainRequiredConfirmations,
      chainFinalized: circleTransactions.chainFinalized,
      chainCommitment: circleTransactions.chainCommitment,
      chainSlot: circleTransactions.chainSlot,
    })
    .from(withdrawalRequests)
    .leftJoin(circleTransactions, eq(circleTransactions.circleTransactionId, withdrawalRequests.circleTransactionId))
    .where(eq(withdrawalRequests.userId, userId))
    .orderBy(desc(withdrawalRequests.requestedAt))
    .limit(limit);
  return rows.map(({ request, providerState, txHash, networkFee, ...chain }) => ({
    ...publicWithdrawal(request),
    providerState,
    txHash,
    networkFee,
    ...chain,
  }));
}

export type { CustomerWalletRecord };
