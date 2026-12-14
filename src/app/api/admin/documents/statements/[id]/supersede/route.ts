import { NextResponse } from "next/server";
import { requireAdminPermission, writeAdminAudit } from "@/lib/admin-access";
import { ApiError, readJson, route } from "@/lib/http";
import { supersedeStatement } from "@/lib/documents/service";

export const dynamic = "force-dynamic";

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { user: admin } = await requireAdminPermission("documents.reissue");
  const { id } = await ctx.params;
  const body = await readJson(req);
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (reason.length < 5) throw new ApiError(400, "A replacement reason is required");
  try {
    const result = await supersedeStatement(admin.email, id, reason);
    await writeAdminAudit({
      actorEmail: admin.email, action: "document.statement.supersede", entity: "account_statement", entityId: id,
      after: { replacementId: result.replacement.id, reference: result.replacement.reference, pdfSha256: result.sha256 },
      reason,
    });
    return NextResponse.json({ ok: true, replacement: result.replacement, pageCount: result.pageCount, pdfSha256: result.sha256 });
  } catch (error) {
    throw new ApiError(409, error instanceof Error ? error.message : "Statement replacement failed");
  }
});
