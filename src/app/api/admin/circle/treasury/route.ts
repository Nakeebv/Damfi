import { NextResponse } from "next/server";
import { requireAdminPermission, writeAdminAudit } from "@/lib/admin-access";
import { ApiError, readJson, route } from "@/lib/http";
import { getCircleCapabilities } from "@/lib/circle/capabilities";
import {
  getTreasuryLiquidity,
  listTreasuryRegistry,
  registerTreasury,
  setTreasuryStatus,
} from "@/lib/circle/treasury";

export const dynamic = "force-dynamic";

/** GET /api/admin/circle/treasury — registered treasuries and actual balances. */
export const GET = route(async () => {
  const { user: _admin } = await requireAdminPermission("finance.view");
  const rows = await listTreasuryRegistry();
  const items = await Promise.all(
    rows.map(async (treasury) => {
      const liquidity = await getTreasuryLiquidity(treasury);
      return {
        id: treasury.id,
        environment: treasury.environment,
        network: treasury.network,
        blockchain: treasury.blockchain,
        asset: treasury.asset,
        address: treasury.address,
        circleWalletId: treasury.circleWalletId,
        status: treasury.status,
        priority: treasury.priority,
        providerBalance: liquidity.providerBalance,
        committed: liquidity.committed,
        available: liquidity.available,
        withdrawable: liquidity.withdrawable,
        reason: liquidity.reason,
        verifiedAt: treasury.verifiedAt,
      };
    }),
  );
  return NextResponse.json({ items });
});

/** POST /api/admin/circle/treasury — register an existing Circle wallet or change status. */
export const POST = route(async (req: Request) => {
  const { user: admin } = await requireAdminPermission("finance.approve");
  if (!getCircleCapabilities().wallets.available) {
    return NextResponse.json({ error: "Circle Wallets are not enabled.", code: "provider_unavailable" }, { status: 503 });
  }
  const body = await readJson(req);
  const action = typeof body.action === "string" ? body.action : "register";

  if (action === "register") {
    const circleWalletId = typeof body.circleWalletId === "string" ? body.circleWalletId.trim() : "";
    const blockchain = typeof body.blockchain === "string" ? body.blockchain.trim() : "";
    if (!circleWalletId || !blockchain) throw new ApiError(400, "Circle wallet ID and blockchain are required");
    const treasury = await registerTreasury({
      actor: admin,
      circleWalletId,
      blockchain,
      asset: typeof body.asset === "string" ? body.asset : "USDC",
      label: typeof body.label === "string" ? body.label : undefined,
      priority: typeof body.priority === "number" ? body.priority : Number(body.priority) || 0,
    });
    await writeAdminAudit({
      actorEmail: admin.email,
      action: "circle.treasury.register",
      entity: "circle_treasury",
      entityId: treasury.id,
      after: { blockchain: treasury.blockchain, circleWalletId: treasury.circleWalletId, status: treasury.status },
    });
    return NextResponse.json({ ok: true, item: treasury });
  }

  if (action === "status") {
    const id = typeof body.id === "string" ? body.id : "";
    const status = body.status;
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(400, "Invalid treasury id");
    if (status !== "active" && status !== "inactive" && status !== "restricted") {
      throw new ApiError(400, "Invalid treasury status");
    }
    const treasury = await setTreasuryStatus(id, status);
    await writeAdminAudit({
      actorEmail: admin.email,
      action: "circle.treasury.status",
      entity: "circle_treasury",
      entityId: treasury.id,
      after: { status: treasury.status },
    });
    return NextResponse.json({ ok: true, item: treasury });
  }

  throw new ApiError(400, "Unknown treasury action");
});
