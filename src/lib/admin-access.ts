import { notFound } from "next/navigation";
import { getCurrentUser } from "./auth";
import { ApiError } from "./http";

/**
 * Administration is a separate role from customer access. Configure
 * DAMFI_ADMIN_EMAILS in the deployment secret store. Falls back to the internal
 * engineering allowlist for local work; never grants anonymous access.
 */
export async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) notFound();
  const raw = process.env.DAMFI_ADMIN_EMAILS || process.env.DAMFI_INTERNAL_EMAILS || "";
  const allowed = raw.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (!allowed.includes(user.email.toLowerCase())) notFound();
  return user;
}

/** API-safe admin gate: 404 rather than a redirect or an HTML error page. */
export async function requireAdminApi() {
  const user = await getCurrentUser();
  if (!user) throw new ApiError(401, "Please sign in to continue");
  const raw = process.env.DAMFI_ADMIN_EMAILS || process.env.DAMFI_INTERNAL_EMAILS || "";
  const allowed = raw.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (!allowed.includes(user.email.toLowerCase())) throw new ApiError(404, "Not found");
  return user;
}

/** Append an immutable admin audit record. */
export async function writeAdminAudit(input: {
  actorEmail: string;
  action: string;
  entity: string;
  entityId?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  reason?: string | null;
}) {
  const { db } = await import("@/db");
  const { adminAuditLogs } = await import("@/db/schema");
  await db.insert(adminAuditLogs).values({
    actorEmail: input.actorEmail,
    action: input.action,
    entity: input.entity,
    entityId: input.entityId ?? null,
    before: input.before ?? null,
    after: input.after ?? null,
    reason: input.reason ?? null,
  });
}
