import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { circleMintBankAccounts, circleMintDeposits } from "@/db/schema";
import { getCircleConfig } from "./config";
import { CircleError } from "./errors";
import { mintClient } from "./runtime";

/**
 * Circle Mint (business account) integration.
 *
 * Circle Mint is a business treasury product. Its balances and wire
 * instructions belong to Damcospace, not to an individual DamFi customer.
 * There is no customer virtual account in this API, and none is fabricated.
 *
 * Minting happens by sending a wire to the business account and converting the
 * settled fiat balance; redemption is a payout to a verified bank account. The
 * API has no separate "mint" call.
 *
 * Source: https://developers.circle.com/api-reference/circle-mint
 */

export type MintMoney = { amount: string; currency: string };

export type MintBalances = {
  available: MintMoney[];
  unsettled: MintMoney[];
};

export type MintWireAccount = {
  id: string;
  type?: string;
  status?: string;
  description?: string;
  trackingRef?: string;
  currencies: string[];
};

export type MintWireInstructions = {
  trackingRef?: string;
  beneficiary?: { name?: string; address1?: string; address2?: string };
  beneficiaryBank?: {
    name?: string;
    swiftCode?: string;
    routingNumber?: string;
    accountNumber?: string;
    currency?: string;
    address?: string;
    city?: string;
    postalCode?: string;
    country?: string;
  };
};

export type MintDeposit = {
  id: string;
  amount: string;
  currency: string;
  status: string;
  bankAccountId?: string;
  senderName?: string;
  trackingRef?: string;
  customerExternalRef?: string;
  createDate?: string;
};

function money(value: unknown): MintMoney | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.amount !== "string" || typeof row.currency !== "string") return null;
  return { amount: row.amount, currency: row.currency };
}

export async function getMintBalances(): Promise<MintBalances> {
  const client = mintClient();
  const response = await client.get<{ data?: { available?: unknown[]; unsettled?: unknown[] } }>(
    "/v1/businessAccount/balances",
  );
  return {
    available: (response.data?.available ?? []).map(money).filter((row): row is MintMoney => row !== null),
    unsettled: (response.data?.unsettled ?? []).map(money).filter((row): row is MintMoney => row !== null),
  };
}

export async function listWireAccounts(): Promise<MintWireAccount[]> {
  const client = mintClient();
  const response = await client.get<{ data?: unknown }>("/v1/businessAccount/banks/wires");
  const rows = Array.isArray(response.data) ? response.data : [];
  return rows.map((row) => {
    const value = row as Record<string, unknown>;
    const transferTypes = (value.transferTypesInfo ?? {}) as Record<string, { currencies?: string[] }>;
    const currencies = Object.values(transferTypes).flatMap((entry) => entry?.currencies ?? []);
    return {
      id: String(value.id ?? ""),
      type: value.type ? String(value.type) : undefined,
      status: value.status ? String(value.status) : undefined,
      description: value.description ? String(value.description) : undefined,
      trackingRef: value.trackingRef ? String(value.trackingRef) : undefined,
      currencies: [...new Set(currencies)],
    };
  });
}

export async function getWireInstructions(bankAccountId: string, currency: "USD" | "EUR" = "USD"): Promise<MintWireInstructions> {
  const client = mintClient();
  const response = await client.get<{ data?: MintWireInstructions }>(
    `/v1/businessAccount/banks/wires/${bankAccountId}/instructions`,
    { query: { currency } },
  );
  return response.data ?? {};
}

export async function listMintDeposits(): Promise<MintDeposit[]> {
  const client = mintClient();
  const response = await client.get<{ data?: unknown }>("/v1/businessAccount/deposits");
  const rows = Array.isArray(response.data) ? response.data : [];
  return rows.flatMap((row) => {
    const value = row as Record<string, unknown>;
    const amount = money(value.amount);
    if (!value.id || !amount) return [];
    return [
      {
        id: String(value.id),
        amount: amount.amount,
        currency: amount.currency,
        status: String(value.status ?? "unknown"),
        bankAccountId: value.bankAccountId ? String(value.bankAccountId) : undefined,
        senderName: value.senderName ? String(value.senderName) : undefined,
        trackingRef: value.trackingRef ? String(value.trackingRef) : undefined,
        customerExternalRef: value.customerExternalRef ? String(value.customerExternalRef) : undefined,
        createDate: value.createDate ? String(value.createDate) : undefined,
      },
    ];
  });
}

/** Persist business-level wire accounts and their instructions for the admin view. */
export async function syncMintBankAccounts(): Promise<MintWireAccount[]> {
  const config = getCircleConfig();
  const accounts = await listWireAccounts();
  for (const account of accounts) {
    if (!account.id) continue;
    const instructions = await getWireInstructions(account.id).catch(() => null);
    await db
      .insert(circleMintBankAccounts)
      .values({
        environment: config.environment,
        circleBankAccountId: account.id,
        type: account.type ?? "wire",
        status: account.status ?? "unknown",
        description: account.description ?? null,
        trackingRef: account.trackingRef ?? null,
        currencies: account.currencies,
        instructions: instructions ? (instructions as unknown as Record<string, unknown>) : null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: circleMintBankAccounts.circleBankAccountId,
        set: {
          status: account.status ?? "unknown",
          description: account.description ?? null,
          trackingRef: account.trackingRef ?? null,
          currencies: account.currencies,
          instructions: instructions ? (instructions as unknown as Record<string, unknown>) : null,
          updatedAt: new Date(),
        },
      });
  }
  return accounts;
}

/** Persist business receipts. They remain unmatched until an admin allocates them. */
export async function syncMintDeposits(): Promise<MintDeposit[]> {
  const config = getCircleConfig();
  const deposits = await listMintDeposits();
  for (const deposit of deposits) {
    await db
      .insert(circleMintDeposits)
      .values({
        environment: config.environment,
        circleDepositId: deposit.id,
        amount: deposit.amount,
        currency: deposit.currency,
        status: deposit.status,
        bankAccountId: deposit.bankAccountId ?? null,
        senderName: deposit.senderName ?? null,
        trackingRef: deposit.trackingRef ?? null,
        customerExternalRef: deposit.customerExternalRef ?? null,
        raw: deposit as unknown as Record<string, unknown>,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: circleMintDeposits.circleDepositId,
        set: {
          status: deposit.status,
          senderName: deposit.senderName ?? null,
          trackingRef: deposit.trackingRef ?? null,
          customerExternalRef: deposit.customerExternalRef ?? null,
          updatedAt: new Date(),
        },
      });
  }
  return deposits;
}

/**
 * Create a business redemption (USDC -> fiat). This is a treasury operation and
 * is never exposed as a customer withdrawal. Requires an already-verified bank
 * account and the explicit redemption flag.
 */
export async function createRedemption(input: {
  bankAccountId: string;
  amount: string;
  currency: "USD" | "EUR";
  idempotencyKey: string;
  beneficiaryEmail: string;
  customerExternalRef?: string;
}): Promise<{ id: string; status: string }> {
  const config = getCircleConfig();
  if (!config.mint.redemptionsEnabled) {
    throw new CircleError("Circle Mint redemptions are not enabled", { status: 503, code: "circle_mint_redemptions_disabled" });
  }
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(input.amount) || Number(input.amount) <= 0) {
    throw new CircleError("Redemption amount must be a positive fiat amount with at most 2 decimals", {
      status: 400,
      code: "circle_invalid_amount",
    });
  }
  const client = mintClient();
  const response = await client.post<{ data?: { id?: string; status?: string } }>("/v1/businessAccount/payouts", {
    body: {
      idempotencyKey: input.idempotencyKey,
      destination: { type: "wire", id: input.bankAccountId },
      amount: { amount: input.amount, currency: input.currency },
      metadata: {
        beneficiaryEmail: input.beneficiaryEmail,
        ...(input.customerExternalRef ? { customerExternalRef: input.customerExternalRef.slice(0, 36) } : {}),
      },
    },
  });
  if (!response.data?.id) {
    throw new CircleError("Circle Mint did not return a payout", { status: 502, code: "circle_invalid_response" });
  }
  return { id: response.data.id, status: response.data.status ?? "pending" };
}

/** Local mirror of persisted business funding accounts. */
export async function storedMintBankAccounts(environment: string) {
  return db
    .select()
    .from(circleMintBankAccounts)
    .where(eq(circleMintBankAccounts.environment, environment))
    .orderBy(circleMintBankAccounts.createdAt);
}

export async function storedMintDeposits(environment: string, allocationStatus?: "unmatched" | "allocated" | "ignored") {
  const where = allocationStatus
    ? and(eq(circleMintDeposits.environment, environment), eq(circleMintDeposits.allocationStatus, allocationStatus))
    : eq(circleMintDeposits.environment, environment);
  return db.select().from(circleMintDeposits).where(where).orderBy(circleMintDeposits.createdAt);
}
