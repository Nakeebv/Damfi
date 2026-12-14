import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  circleMintDeposits,
  circleReconciliationIssues,
  circleTransactions,
  circleWallets,
  circleWebhookEvents,
  withdrawalRequests,
} from "@/db/schema";
import { requireAdminPermission } from "@/lib/admin-access";
import { route } from "@/lib/http";
import { publicCircleConfig } from "@/lib/circle/config";
import { getCircleCapabilities } from "@/lib/circle/capabilities";
import { getCircleReadiness } from "@/lib/circle/readiness-server";

export const dynamic = "force-dynamic";

/** GET /api/admin/circle/overview — operational state without secrets. */
export const GET = route(async () => {
  const { user: _admin } = await requireAdminPermission("system.view");
  const [withdrawals, webhooks, issues, wallets, treasury, mintDeposits, providerTransactions] = await Promise.all([
    db
      .select({ status: withdrawalRequests.status, n: sql<number>`count(*)::int` })
      .from(withdrawalRequests)
      .groupBy(withdrawalRequests.status),
    db
      .select({ status: circleWebhookEvents.status, n: sql<number>`count(*)::int` })
      .from(circleWebhookEvents)
      .groupBy(circleWebhookEvents.status),
    db
      .select({ severity: circleReconciliationIssues.severity, n: sql<number>`count(*)::int` })
      .from(circleReconciliationIssues)
      .where(eq(circleReconciliationIssues.status, "open"))
      .groupBy(circleReconciliationIssues.severity),
    db.select({ n: sql<number>`count(*)::int` }).from(circleWallets).where(eq(circleWallets.purpose, "customer")),
    db.select({ n: sql<number>`count(*)::int` }).from(circleWallets).where(eq(circleWallets.purpose, "treasury")),
    db.select({ n: sql<number>`count(*)::int` }).from(circleMintDeposits).where(eq(circleMintDeposits.allocationStatus, "unmatched")),
    db.select({ n: sql<number>`count(*)::int` }).from(circleTransactions),
  ]);

  const readiness = await getCircleReadiness();

  return NextResponse.json({
    environment: readiness.environmentLabel,
    config: publicCircleConfig(),
    capabilities: getCircleCapabilities(),
    readiness,
    counts: {
      withdrawals: Object.fromEntries(withdrawals.map((row) => [row.status, row.n])),
      webhooks: Object.fromEntries(webhooks.map((row) => [row.status, row.n])),
      openIssues: Object.fromEntries(issues.map((row) => [row.severity, row.n])),
      customerWallets: wallets[0]?.n ?? 0,
      treasuryWallets: treasury[0]?.n ?? 0,
      unmatchedMintDeposits: mintDeposits[0]?.n ?? 0,
      providerTransactions: providerTransactions[0]?.n ?? 0,
    },
  });
});
