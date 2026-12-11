import { getCircleConfig } from "./config";
import { entitySecretCiphertext } from "./entity-secret";
import { CircleError } from "./errors";
import { walletsClient } from "./runtime";
import { uuidV5 } from "./ids";

/**
 * Circle transaction lifecycle.
 *
 * State values are Circle's documented states. `COMPLETE` is the only success
 * state that finalizes money; `CONFIRMED` is broadcast but not final.
 */
export type CircleTransactionState =
  | "INITIATED"
  | "CLEARED"
  | "QUEUED"
  | "SENT"
  | "STUCK"
  | "CONFIRMED"
  | "COMPLETE"
  | "FAILED"
  | "DENIED"
  | "CANCELLED";

export const CIRCLE_TERMINAL_SUCCESS: CircleTransactionState[] = ["COMPLETE"];
export const CIRCLE_TERMINAL_FAILURE: CircleTransactionState[] = ["FAILED", "DENIED", "CANCELLED"];

export type CircleTransaction = {
  id: string;
  state: CircleTransactionState;
  blockchain: string;
  transactionType?: "INBOUND" | "OUTBOUND";
  walletId?: string;
  tokenId?: string | null;
  amounts?: string[];
  amountInUSD?: string;
  sourceAddress?: string;
  destinationAddress?: string;
  txHash?: string;
  networkFee?: string;
  networkFeeInUSD?: string;
  errorReason?: string;
  errorDetails?: string | null;
  refId?: string;
  operation?: string;
  createDate?: string;
  updateDate?: string;
  firstConfirmDate?: string;
  blockHeight?: number;
};

type TransactionResponse = { data?: { transaction?: CircleTransaction } };

function requireEntitySecret(): string {
  const secret = getCircleConfig().wallets.entitySecret;
  if (!secret) throw new CircleError("Circle entity secret is not configured", { status: 503, code: "circle_not_configured" });
  return secret;
}

/**
 * Submit a USDC transfer from a developer-controlled wallet.
 *
 * `idempotencyKey` must be derived from the DamFi operation. Reusing it makes
 * the request exactly-once at Circle even if the caller retries after a
 * timeout.
 */
export async function createTransfer(input: {
  walletId: string;
  tokenId: string;
  destinationAddress: string;
  amount: string;
  idempotencyKey: string;
  refId?: string;
  feeLevel?: "LOW" | "MEDIUM" | "HIGH";
}): Promise<{ id: string; state: CircleTransactionState }> {
  const client = walletsClient();
  const ciphertext = await entitySecretCiphertext(client, requireEntitySecret());
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/.test(input.amount) || Number(input.amount) <= 0) {
    throw new CircleError("Amount must be a positive USDC decimal with at most 6 decimals", {
      status: 400,
      code: "circle_invalid_amount",
    });
  }

  const response = await client.post<{ data?: { id: string; state: CircleTransactionState } }>(
    "/v1/w3s/developer/transactions/transfer",
    {
      body: {
        idempotencyKey: input.idempotencyKey,
        walletId: input.walletId,
        tokenId: input.tokenId,
        destinationAddress: input.destinationAddress,
        amounts: [input.amount],
        feeLevel: input.feeLevel ?? "MEDIUM",
        ...(input.refId ? { refId: input.refId.slice(0, 100) } : {}),
        entitySecretCiphertext: ciphertext,
      },
    },
  );
  const data = response.data;
  if (!data?.id || !data.state) {
    throw new CircleError("Circle did not return a transaction", { status: 502, code: "circle_invalid_response" });
  }
  return { id: data.id, state: data.state };
}

export async function getTransaction(transactionId: string): Promise<CircleTransaction> {
  const client = walletsClient();
  const response = await client.get<TransactionResponse>(`/v1/w3s/transactions/${transactionId}`);
  const transaction = response.data?.transaction;
  if (!transaction?.id) {
    throw new CircleError("Circle transaction was not found", { status: 502, code: "circle_invalid_response" });
  }
  return transaction;
}

export async function listTransactions(input: {
  walletIds?: string[];
  txType?: "INBOUND" | "OUTBOUND";
  pageSize?: number;
  pageAfter?: string;
} = {}): Promise<{ transactions: CircleTransaction[]; nextPageAfter: string | null }> {
  const client = walletsClient();
  const response = await client.get<{
    data?: { transactions?: CircleTransaction[] };
  }>("/v1/w3s/transactions", {
    query: {
      walletIds: input.walletIds?.join(","),
      txType: input.txType,
      pageSize: input.pageSize ?? 50,
      pageAfter: input.pageAfter,
    },
  });
  // Circle exposes the cursor in the Link header; the client returns JSON only,
  // so callers that need exhaustive pagination use pageAfter explicitly.
  return { transactions: response.data?.transactions ?? [], nextPageAfter: null };
}

export async function validateAddress(address: string, blockchain: string): Promise<boolean> {
  const client = walletsClient();
  const response = await client.post<{ data?: { isValid?: boolean } }>("/v1/w3s/transactions/validateAddress", {
    body: { address, blockchain },
  });
  return response.data?.isValid === true;
}

/**
 * Best-effort cancellation. Circle explicitly documents that cancellation can
 * fail after the transaction is broadcast; the caller must keep funds reserved
 * until a terminal state arrives.
 */
export async function cancelTransaction(transactionId: string, operationKey: string): Promise<{ id: string; state: CircleTransactionState }> {
  const client = walletsClient();
  const ciphertext = await entitySecretCiphertext(client, requireEntitySecret());
  const response = await client.post<{ data?: { id: string; state: CircleTransactionState } }>(
    `/v1/w3s/developer/transactions/${transactionId}/cancel`,
    {
      body: {
        idempotencyKey: uuidV5(`circle-cancel:${operationKey}`),
        entitySecretCiphertext: ciphertext,
      },
    },
  );
  const data = response.data;
  if (!data?.id || !data.state) {
    throw new CircleError("Circle did not return a cancellation state", { status: 502, code: "circle_invalid_response" });
  }
  return { id: data.id, state: data.state };
}

export function isTerminal(state: string): boolean {
  return [...CIRCLE_TERMINAL_SUCCESS, ...CIRCLE_TERMINAL_FAILURE].includes(state as CircleTransactionState);
}
