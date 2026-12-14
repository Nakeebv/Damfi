import { NextResponse } from "next/server";
import { requireAdminPermission, writeAdminAudit } from "@/lib/admin-access";
import { ApiError, readJson, route } from "@/lib/http";
import { reissueReceipt } from "@/lib/documents/receipt-service";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { transactions } from "@/db/schema";

export const dynamic = "force-dynamic";

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { user: admin } = await requireAdminPermission("documents.reissue");
  const { id } = await ctx.params;
  const body = await readJson(req);
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (reason.length < 5) throw new ApiError(400, "A replacement reason is required");
  const [tx] = await db.select({ userId: transactions.userId }).from(transactions).where(eq(transactions.id, id)).limit(1);
  if (!tx) throw new ApiError(404, "Transaction not found");
  try {
    const result = await reissueReceipt(admin.email, tx.userId, id, reason);
    await writeAdminAudit({
      actorEmail: admin.email, action: "document.receipt.reissue", entity: "receipt", entityId: id,
      after: { documentId: result.document.id, version: result.document.version, pdfSha256: result.document.sha256 }, reason,
    });
    return NextResponse.json({ ok: true, documentId: result.document.id, version: result.document.version, pdfSha256: result.document.sha256 });
  } catch (error) {
    throw new ApiError(409, error instanceof Error ? error.message : "Receipt reissue failed");
  }
});
