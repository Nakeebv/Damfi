import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { documentDeliveryEvents, financialDocuments } from "@/db/schema";
import { requireAdminPermission } from "@/lib/admin-access";
import { route } from "@/lib/http";
import crypto from "node:crypto";

export const dynamic = "force-dynamic";

export const GET = route(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { user: admin } = await requireAdminPermission("documents.view");
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Document not found" }, { status: 404 });
  const [document] = await db.select().from(financialDocuments).where(eq(financialDocuments.id, id)).limit(1);
  if (!document) return NextResponse.json({ error: "Document not found" }, { status: 404 });
  const bytes = Buffer.from(document.pdfBase64, "base64");
  const hash = crypto.createHash("sha256").update(bytes).digest("hex");
  if (hash !== document.sha256) {
    await db.insert(documentDeliveryEvents).values({ documentId: document.id, userId: admin.id, status: "refused", reason: "admin_pdf_hash_mismatch" });
    return NextResponse.json({ error: "Document integrity verification failed" }, { status: 409 });
  }
  await db.insert(documentDeliveryEvents).values({ documentId: document.id, userId: admin.id, status: "delivered", reason: "admin_document_inspection" });
  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="DamFi_Admin_${document.documentType}_${document.reference.replace(/[^A-Z0-9_-]/gi, "").slice(0, 40)}.pdf"`,
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "X-Document-SHA256": document.sha256,
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
});
