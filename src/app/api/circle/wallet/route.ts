import { NextResponse } from "next/server";
import { requireUser, publicUser } from "@/lib/auth";
import { route } from "@/lib/http";
import { getCapabilities } from "@/lib/capabilities";
import { publicCircleProductStatus } from "@/lib/circle/capabilities";
import { getCustomerWalletViews, listCustomerDeposits, listCustomerWithdrawals, supportedCircleRoutes } from "@/lib/circle/service";

export const dynamic = "force-dynamic";

/**
 * GET /api/circle/wallet — the customer's Circle wallets, deposit routes,
 * deposit history and withdrawal requests. Ownership comes from the session.
 */
export const GET = route(async () => {
  const user = await requireUser();
  const [wallets, deposits, withdrawals] = await Promise.all([
    getCustomerWalletViews(user.id),
    listCustomerDeposits(user.id),
    listCustomerWithdrawals(user.id),
  ]);

  return NextResponse.json({
    user: publicUser(user),
    capabilities: getCapabilities(),
    circle: publicCircleProductStatus(),
    routes: supportedCircleRoutes(),
    wallets,
    deposits,
    withdrawals,
  });
});
