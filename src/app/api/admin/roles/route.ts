import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { adminRoleAssignments, adminRoles, users } from "@/db/schema";
import { requireAdminPermission, writeAdminAudit } from "@/lib/admin-access";
import { ApiError, readJson, route } from "@/lib/http";

export const dynamic = "force-dynamic";

export const POST = route(async (req: Request) => {
  const { user: actor } = await requireAdminPermission("roles.manage");
  const body = await readJson(req);
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "";
  if (reason.length < 5) throw new ApiError(400, "A reason of at least five characters is required");
  if (body.action === "assign") {
    const userId = String(body.userId ?? "");
    const roleId = String(body.roleId ?? "");
    const [target] = await db.select({ id: users.id, email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
    const [role] = await db.select().from(adminRoles).where(eq(adminRoles.id, roleId)).limit(1);
    if (!target || !role) throw new ApiError(404, "User or role not found");
    const allowlist = (process.env.DAMFI_ADMIN_EMAILS || process.env.DAMFI_INTERNAL_EMAILS || "").split(",").map((e) => e.trim().toLowerCase());
    if (!allowlist.includes(target.email.toLowerCase())) throw new ApiError(409, "Target user is not in the administrator allowlist");
    const [existing] = await db.select().from(adminRoleAssignments).where(and(eq(adminRoleAssignments.userId, userId), eq(adminRoleAssignments.roleId, roleId), isNull(adminRoleAssignments.revokedAt))).limit(1);
    if (existing) throw new ApiError(409, "Role is already assigned");
    const [assignment] = await db.insert(adminRoleAssignments).values({ userId, roleId, assignedBy: actor.email }).returning();
    await writeAdminAudit({ actorEmail: actor.email, action: "admin.role.assign", entity: "admin_role_assignment", entityId: assignment.id, after: { userId, role: role.key }, reason });
    return NextResponse.json({ ok: true, assignment });
  }
  if (body.action === "revoke") {
    const assignmentId = String(body.assignmentId ?? "");
    const { revokeRole } = await import("@/lib/admin/rbac");
    try {
      await revokeRole(actor, assignmentId);
      return NextResponse.json({ ok: true });
    } catch (error) {
      throw new ApiError(409, error instanceof Error ? error.message : "Role revocation failed");
    }
  }
  throw new ApiError(400, "Unknown role operation");
});
