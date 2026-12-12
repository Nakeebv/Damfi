import { NextResponse } from "next/server";
import { publicUser, requireUser } from "@/lib/auth";
import { ApiError, assertSameOrigin, readJson, route } from "@/lib/http";
import { enforceRateLimit, userKey } from "@/lib/rate-limit";
import { getCircleCapabilities, publicCircleProductStatus } from "@/lib/circle/capabilities";
import { getCircleConfig } from "@/lib/circle/config";
import {
  getCustomerWalletViews,
  listCustomerCreationRequests,
  listCustomerDeposits,
  listCustomerWithdrawals,
  supportedCircleRoutes,
  walletCreationGate,
} from "@/lib/circle/service";
import { requestCustomerWallet } from "@/lib/circle/wallet-creation";
import { getWithdrawalLiquidity } from "@/lib/circle/withdrawals";
import { circleDepositAddressSchema } from "@/lib/validation";
import { CIRCLE_ASSETS, circleNetworksForAsset } from "@/lib/circle/catalog";

export const dynamic = "force-dynamic";

/**
 * GET /api/circle/wallet — the customer's Circle wallets, addresses, creation
 * attempts, deposit routes and history. Ownership comes from the session.
 */
export const GET = route(async (req: Request) => {
  const user = await requireUser();
  const [wallets, deposits, withdrawals, creationRequests] = await Promise.all([
    getCustomerWalletViews(user.id),
    listCustomerDeposits(user.id),
    listCustomerWithdrawals(user.id),
    listCustomerCreationRequests(user.id),
  ]);

  const capabilities = getCircleCapabilities();
  const config = getCircleConfig();
  const gate = walletCreationGate();
  const withLiquidity = new URL(req.url).searchParams.get("liquidity") === "1";
  const baseRoutes = supportedCircleRoutes();
  const routes = withLiquidity
    ? await Promise.all(baseRoutes.map(async (route) => ({ ...route, ...(await getWithdrawalLiquidity(user.id, route.id)) })))
    : baseRoutes;

  return NextResponse.json({
    user: publicUser(user),
    capabilities: {
      receiving: false,
      payouts: false,
      cryptoWithdrawals: capabilities.withdrawals.available,
      cryptoDeposits: capabilities.deposits.available,
      circleWallets: capabilities.wallets.available,
      kyc: false,
      conversion: false,
      bills: false,
    },
    circle: {
      ...publicCircleProductStatus(),
      walletCreation: gate.available,
      walletCreationReason: gate.reason,
      readonlyVerified: config.wallets.readonlyVerificationPassed,
      environment: config.environment,
    },
    walletCreation: gate,
    assets: Object.values(CIRCLE_ASSETS).map((asset) => ({
      code: asset.code,
      name: asset.name,
      decimals: asset.decimals,
      enabled: asset.enabled,
      ledgerCompatible: asset.ledgerCompatible,
      networks: asset.enabled ? circleNetworksForAsset(asset.code).map((network) => network.id) : [],
    })),
    routes,
    wallets,
    creationRequests,
    deposits,
    withdrawals,
  });
});

/**
 * POST /api/circle/wallet { network } — create the customer's wallet on one
 * network using the existing Circle service. The read-only verification gate,
 * operator enablement, credentials and provider response are all required.
 */
export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireUser();
  await enforceRateLimit(userKey(user.id, "circle-wallet-create"), 10, 60_000);

  const gate = walletCreationGate();
  if (!gate.available) {
    return NextResponse.json(
      { error: gate.reason ?? "Wallet creation isn't available on this account.", code: "provider_unavailable" },
      { status: 503 },
    );
  }

  const parsed = circleDepositAddressSchema.safeParse(await readJson(req));
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Choose a supported network");

  const { wallet, attempt } = await requestCustomerWallet(user.id, parsed.data.network);
  return NextResponse.json(
    {
      ok: true,
      wallet: {
        network: attempt.network,
        label: attempt.label,
        blockchain: wallet.blockchain,
        address: wallet.address,
        state: wallet.state,
        asset: "USDC",
      },
      creation: attempt,
    },
    { status: attempt.status === "succeeded" ? 200 : 202 },
  );
});
