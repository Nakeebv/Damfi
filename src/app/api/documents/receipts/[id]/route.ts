import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { route } from "@/lib/http";
import { getReceiptPdf } from "@/lib/documents/receipt-service";
import { enforceRateLimit, userKey } from "@/lib/rate-limit";
import { requireFeature } from "@/lib/features";

export const dynamic = "force-dynamic";

export const GET = route(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser();
  await requireFeature("receipts");
  await enforceRateLimit(userKey(user.id, "receipt-download"), 30, 60_000);
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
  try {
    const result = await getReceiptPdf(user.id, id);
    if (!result) return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
    return new NextResponse(new Uint8Array(result.bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${result.filename}"`,
        "Content-Length": String(result.bytes.byteLength),
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "The receipt could not be generated." }, { status: 500 });
  }
});
