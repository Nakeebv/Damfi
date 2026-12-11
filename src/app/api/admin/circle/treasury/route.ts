import { NextResponse } from "next/server";
import { requireAdminApi, writeAdminAudit } from "@/lib/admin-access";
import { ApiError, readJson, route } from "@/lib/http";
import { getCircleCapabilities } from "@/lib/circle/capabilities";
import { getCircleConfig } from "@/lib/circle/config";
import { networkByBlockchain } from "@/lib/circle/catalog";
import { ensureTreasuryWallet, listTreasuryWallets } from "@/lib/circle/wallets";

export const dynamic = "force-dynamic";

/** GET /api/admin/circle/treasury — DamFi-owned withdrawal liquidity wallets. */
export const GET = route(async () => {
  await requireAdminApi();
  const config = getCircleConfig();
  const wallets = await listTreasuryWallets();
  return NextResponse.json({
    items: wallets.map((wallet) => ({
      id: wallet.id,
      blockchain: wallet.blockchain,
      network: networkByBlockchain(wallet.blockchain, config.environment)?.id ?? wallet.blockchain,
      address: wallet.address,
      state: wallet.state,
      createdAt: wallet.createdAt,
    })),
  });
});

/** POST /api/admin/circle/treasury { network } — create a treasury wallet. */
export const POST = route(async (req: Request) => {
  const admin = await requireAdminApi();
  if (!getCircleCapabilities().wallets.available) {
    return NextResponse.json({ error: "Circle Wallets are not enabled.", code: "provider_unavailable" }, { status: 503 });
  }
  const body = await readJson(req);
  const network = typeof body.network === "string" ? body.network : "";
  if (!network) throw new ApiError(400, "Choose a network");

  const wallet = await ensureTreasuryWallet(network);
  await writeAdminAudit({
    actorEmail: admin.email,
    action: "circle.treasury.create",
    entity: "circle_wallet",
    entityId: wallet.id,
    after: { blockchain: wallet.blockchain, address: wallet.address },
  });

  return NextResponse.json({ ok: true, item: { id: wallet.id, blockchain: wallet.blockchain, address: wallet.address } });
});
