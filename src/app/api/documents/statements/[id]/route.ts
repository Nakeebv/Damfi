import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { route } from "@/lib/http";
import { getStatementPdf, statementFilename } from "@/lib/documents/service";
import { enforceRateLimit, userKey } from "@/lib/rate-limit";
import { requireFeature } from "@/lib/features";

export const dynamic = "force-dynamic";

export const GET = route(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser();
  await requireFeature("statements");
  await enforceRateLimit(userKey(user.id, "statement-download"), 30, 60_000);
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Statement not found" }, { status: 404 });
  try {
    const result = await getStatementPdf(user.id, id);
    if (!result) return NextResponse.json({ error: "Statement not found" }, { status: 404 });
    const filename = statementFilename(result.statement);
    return new NextResponse(new Uint8Array(result.bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(result.bytes.byteLength),
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
        "X-Document-SHA256": result.statement.pdfSha256 ?? "",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  } catch {
    return NextResponse.json({ error: "The statement could not be verified for delivery." }, { status: 409 });
  }
});
