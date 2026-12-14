import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { users, withdrawalRequests } from "@/db/schema";
import { requireAdminPermission } from "@/lib/admin-access";
import { route } from "@/lib/http";
import { publicWithdrawal } from "@/lib/circle/withdrawals";

export const dynamic = "force-dynamic";

/** GET /api/admin/circle/withdrawals — approval and execution queue. */
export const GET = route(async () => {
  const { user: _admin } = await requireAdminPermission("finance.view");
  const rows = await db
    .select({
      withdrawal: withdrawalRequests,
      email: users.email,
      fullName: users.fullName,
    })
    .from(withdrawalRequests)
    .innerJoin(users, eq(users.id, withdrawalRequests.userId))
    .orderBy(desc(withdrawalRequests.requestedAt))
    .limit(200);

  return NextResponse.json({
    items: rows.map((row) => ({
      ...publicWithdrawal(row.withdrawal),
      user: { email: row.email, name: row.fullName },
    })),
  });
});
