import { NextResponse } from "next/server";
import { requireAdminPermission, writeAdminAudit } from "@/lib/admin-access";
import { route } from "@/lib/http";
import { getCircleCapabilities } from "@/lib/circle/capabilities";
import { getCircleConfig } from "@/lib/circle/config";
import { getMintBalances, storedMintBankAccounts, storedMintDeposits, syncMintBankAccounts, syncMintDeposits } from "@/lib/circle/mint";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/circle/mint — business-level Circle Mint balances, verified
 * funding instructions and receipts. These are never customer balances.
 */
export const GET = route(async () => {
  const { user: _admin } = await requireAdminPermission("finance.view");
  const config = getCircleConfig();
  const capabilities = getCircleCapabilities();
  const accounts = await storedMintBankAccounts(config.environment);
  const deposits = await storedMintDeposits(config.environment);

  let balances: Awaited<ReturnType<typeof getMintBalances>> | null = null;
  let error: string | null = null;
  if (capabilities.mintBalances.available) {
    try {
      balances = await getMintBalances();
    } catch {
      error = "Circle Mint balances could not be read. Check the credentials and account status.";
    }
  }

  return NextResponse.json({ capabilities: capabilities.mintBalances, balances, error, accounts, deposits });
});

/** POST /api/admin/circle/mint — sync business wire accounts and receipts. */
export const POST = route(async () => {
  const { user: admin } = await requireAdminPermission("finance.approve");
  const capabilities = getCircleCapabilities();
  if (!capabilities.mintBalances.available) {
    return NextResponse.json({ error: "Circle Mint is not enabled on this deployment.", code: "provider_unavailable" }, { status: 503 });
  }

  const accounts = await syncMintBankAccounts();
  const deposits = await syncMintDeposits();
  await writeAdminAudit({
    actorEmail: admin.email,
    action: "circle.mint.sync",
    entity: "circle_mint",
    after: { accounts: accounts.length, deposits: deposits.length },
  });

  return NextResponse.json({ ok: true, accounts: accounts.length, deposits: deposits.length });
});
