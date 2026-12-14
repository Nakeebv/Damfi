import { notFound } from "next/navigation";
import { getCurrentUser } from "./auth";
import { ApiError } from "./http";
import { getAdminAccess, type Permission } from "./admin/rbac";

/** Admin pages require the base admin permission and a valid active role. */
export async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) notFound();
  const access = await getAdminAccess(user);
  if (!access?.permissions.includes("admin.access")) notFound();
  return user;
}

/** Page-level specific permission. Uses 404 so protected pages are not enumerable. */
export async function requireAdminPage(permission: Permission) {
  const user = await getCurrentUser();
  if (!user) notFound();
  const access = await getAdminAccess(user);
  if (!access?.permissions.includes(permission)) notFound();
  return user;
}

/** API-safe admin gate: 401 for unauthenticated, 403/404 for unauthorized. */
export async function requireAdminApi() {
  const user = await getCurrentUser();
  if (!user) throw new ApiError(401, "Please sign in to continue");
  const access = await getAdminAccess(user);
  if (!access) throw new ApiError(403, "Not authorized");
  return user;
}

/** Specific server-side permission gate. Never rely on hidden UI. */
export async function requireAdminPermission(permission: Permission) {
  const user = await getCurrentUser();
  if (!user) throw new ApiError(401, "Please sign in to continue");
  const access = await getAdminAccess(user);
  if (!access) throw new ApiError(403, "Not authorized");
  if (!access.permissions.includes(permission)) throw new ApiError(403, "This action requires additional administrator permission");
  return { user, access };
}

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
