import {
  customerAccountCode,
  customerReservedAccountCode,
  postJournal,
  SYSTEM_ACCOUNTS,
} from "@/lib/double-entry";
import { credit, type Tx } from "@/lib/ledger";
import type { AssetCode } from "@/lib/assets";
import { parseDecimal, toDbFixed8 } from "@/lib/decimal";

/**
 * Ledger postings for Circle activity.
 *
 * Circle is the provider source of truth for on-chain execution; the DamFi
 * double-entry ledger remains the source of truth for customer balances.
 * Provider wallet balances are never copied into a customer balance.
 */

const amount8 = (value: string | number) => toDbFixed8(parseDecimal(value));

/** Credit a confirmed inbound deposit. Only called after authoritative proof. */
export async function postCircleDeposit(
  tx: Tx,
  input: { userId: string; asset: AssetCode; amount: string; circleTransactionId: string },
) {
  const amount = amount8(input.amount);
  const reference = `circle:deposit:${input.circleTransactionId}`;

  const { journalId } = await postJournal(tx, {
    reference,
    kind: "circle_deposit",
    description: `Confirmed Circle ${input.asset} deposit`,
    idempotencyKey: reference,
    metadata: {
      provider: "circle",
      circleTransactionId: input.circleTransactionId,
      userId: input.userId,
      asset: input.asset,
      amount,
    },
    entries: [
      {
        code: SYSTEM_ACCOUNTS.circleClearing(input.asset),
        name: `Circle treasury clearing (${input.asset})`,
        type: "asset",
        currency: input.asset,
        isSystem: true,
        debit: amount,
      },
      {
        code: customerAccountCode(input.userId, input.asset),
        name: `Customer ${input.asset} available balance`,
        type: "liability",
        currency: input.asset,
        ownerUserId: input.userId,
        credit: amount,
      },
    ],
  });
  await credit(tx, input.userId, input.asset, amount);
  return { journalId, amount };
}

/**
 * Reserve the full customer debit (principal + DamFi fee) before submitting a
 * withdrawal. The customer's spendable balance drops immediately; the funds
 * remain a customer liability in the reserved account until settlement.
 */
export async function reserveCircleWithdrawal(
  tx: Tx,
  input: { userId: string; asset: AssetCode; amount: string; fee: string; withdrawalId: string },
) {
  const total = toDbFixed8(parseDecimal(input.amount) + parseDecimal(input.fee));
  const reference = `circle:withdraw:reserve:${input.withdrawalId}`;
  const { journalId } = await postJournal(tx, {
    reference,
    kind: "circle_withdrawal_reserve",
    description: `Reserve ${input.asset} for Circle withdrawal`,
    idempotencyKey: reference,
    metadata: {
      provider: "circle",
      withdrawalId: input.withdrawalId,
      userId: input.userId,
      amount: amount8(input.amount),
      fee: amount8(input.fee),
      total,
    },
    entries: [
      {
        code: customerAccountCode(input.userId, input.asset),
        name: `Customer ${input.asset} available balance`,
        type: "liability",
        currency: input.asset,
        ownerUserId: input.userId,
        debit: total,
      },
      {
        code: customerReservedAccountCode(input.userId, input.asset),
        name: `Customer ${input.asset} reserved balance`,
        type: "liability",
        currency: input.asset,
        ownerUserId: input.userId,
        credit: total,
      },
    ],
  });
  return { journalId, total };
}

/** Recognize a terminal Circle success: reserved funds leave DamFi custody. */
export async function settleCircleWithdrawal(
  tx: Tx,
  input: { userId: string; asset: AssetCode; amount: string; fee: string; withdrawalId: string },
) {
  const amount = amount8(input.amount);
  const fee = amount8(input.fee);
  const total = toDbFixed8(parseDecimal(input.amount) + parseDecimal(input.fee));
  const reference = `circle:withdraw:settle:${input.withdrawalId}`;

  const entries = [
    {
      code: customerReservedAccountCode(input.userId, input.asset),
      name: `Customer ${input.asset} reserved balance`,
      type: "liability" as const,
      currency: input.asset,
      ownerUserId: input.userId,
      debit: total,
    },
    {
      code: SYSTEM_ACCOUNTS.circleClearing(input.asset),
      name: `Circle treasury clearing (${input.asset})`,
      type: "asset" as const,
      currency: input.asset,
      isSystem: true,
      credit: amount,
    },
    ...(parseDecimal(fee) > 0n
      ? [
          {
            code: SYSTEM_ACCOUNTS.feeRevenue(input.asset),
            name: `Fee revenue (${input.asset})`,
            type: "revenue" as const,
            currency: input.asset,
            isSystem: true,
            credit: fee,
          },
        ]
      : []),
  ];

  const { journalId } = await postJournal(tx, {
    reference,
    kind: "circle_withdrawal_settlement",
    description: `Settle Circle ${input.asset} withdrawal`,
    idempotencyKey: reference,
    metadata: {
      provider: "circle",
      withdrawalId: input.withdrawalId,
      userId: input.userId,
      amount,
      fee,
      total,
    },
    entries,
  });
  return { journalId };
}

/** Release a reservation after a definitive provider failure or cancellation. */
export async function releaseCircleWithdrawal(
  tx: Tx,
  input: { userId: string; asset: AssetCode; amount: string; fee: string; withdrawalId: string },
) {
  const total = toDbFixed8(parseDecimal(input.amount) + parseDecimal(input.fee));
  const reference = `circle:withdraw:release:${input.withdrawalId}`;
  const { journalId } = await postJournal(tx, {
    reference,
    kind: "circle_withdrawal_release",
    description: `Release reserved ${input.asset} after Circle failure`,
    idempotencyKey: reference,
    metadata: { provider: "circle", withdrawalId: input.withdrawalId, userId: input.userId },
    entries: [
      {
        code: customerReservedAccountCode(input.userId, input.asset),
        name: `Customer ${input.asset} reserved balance`,
        type: "liability",
        currency: input.asset,
        ownerUserId: input.userId,
        debit: total,
      },
      {
        code: customerAccountCode(input.userId, input.asset),
        name: `Customer ${input.asset} available balance`,
        type: "liability",
        currency: input.asset,
        ownerUserId: input.userId,
        credit: total,
      },
    ],
  });
  return { journalId };
}

/**
 * Credit a customer from a verified Circle Mint business receipt. This is only
 * called after an admin explicitly allocates the receipt to that customer.
 */
export async function postMintAllocation(
  tx: Tx,
  input: { userId: string; currency: "USD" | "EUR"; amount: string; depositId: string },
) {
  const amount = amount8(input.amount);
  const reference = `circle:mint:allocation:${input.depositId}`;
  const { journalId } = await postJournal(tx, {
    reference,
    kind: "circle_mint_allocation",
    description: `Allocate Circle Mint ${input.currency} receipt to customer`,
    idempotencyKey: reference,
    metadata: { provider: "circle", depositId: input.depositId, userId: input.userId, amount },
    entries: [
      {
        code: SYSTEM_ACCOUNTS.circleMintCash(input.currency),
        name: `Circle Mint cash (${input.currency})`,
        type: "asset",
        currency: input.currency,
        isSystem: true,
        debit: amount,
      },
      {
        code: customerAccountCode(input.userId, input.currency),
        name: `Customer ${input.currency} available balance`,
        type: "liability",
        currency: input.currency,
        ownerUserId: input.userId,
        credit: amount,
      },
    ],
  });
  await credit(tx, input.userId, input.currency as AssetCode, amount);
  return { journalId };
}
