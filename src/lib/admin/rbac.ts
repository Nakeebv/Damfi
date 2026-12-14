import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { adminRoleAssignments, adminRoles, adminAuditLogs, users } from "@/db/schema";
import { PERMISSIONS, ROLE_DEFINITIONS, effectivePermissions, type Permission } from "@/lib/admin/rbac-definitions";

export { PERMISSIONS, ROLE_DEFINITIONS, effectivePermissions, roleHasPermission } from "@/lib/admin/rbac-definitions";
export type { Permission } from "@/lib/admin/rbac-definitions";

async function ensureRoles() {
  for (const role of ROLE_DEFINITIONS) {
    await db.insert(adminRoles).values({ key: role.key, name: role.name, permissions: [...role.permissions], system: true }).onConflictDoUpdate({
      target: adminRoles.key,
      set: { name: role.name, permissions: [...role.permissions] },
    });
  }
}

function allowlisted(email: string) {
  const raw = process.env.DAMFI_ADMIN_EMAILS || process.env.DAMFI_INTERNAL_EMAILS || "";
  return raw.split(",").map((item) => item.trim().toLowerCase()).filter(Boolean).includes(email.toLowerCase());
}

/** Bootstrap only when no assignment exists at all (legacy allowlist migration). */
async function bootstrapIfEmpty(userId: string) {
  const [assignment] = await db.select({ id: adminRoleAssignments.id }).from(adminRoleAssignments).limit(1);
  if (assignment) return;
  const [role] = await db.select().from(adminRoles).where(eq(adminRoles.key, "super_admin")).limit(1);
  if (!role) return;
  await db.insert(adminRoleAssignments).values({ userId, roleId: role.id, assignedBy: "system:bootstrap" }).onConflictDoNothing();
  await db.insert(adminAuditLogs).values({ actorEmail: "system:bootstrap", action: "admin.role.bootstrap", entity: "admin_role_assignment", entityId: role.id, after: { userId, role: "super_admin" }, reason: "Bootstrap super administrator" });
}

export async function getAdminAccess(user: { id: string; email: string }) {
  if (!allowlisted(user.email)) return null;
  await ensureRoles();
  await bootstrapIfEmpty(user.id);
  const rows = await db
    .select({ role: adminRoles.key, permissions: adminRoles.permissions })
    .from(adminRoleAssignments)
    .innerJoin(adminRoles, eq(adminRoles.id, adminRoleAssignments.roleId))
    .where(and(eq(adminRoleAssignments.userId, user.id), isNull(adminRoleAssignments.revokedAt)));
  if (!rows.length) return null;
  const permissions = effectivePermissions(rows.map((row) => row.role));
  return { roles: rows.map((row) => row.role), permissions };
}

export async function hasAdminPermission(user: { id: string; email: string }, permission: Permission) {
  const access = await getAdminAccess(user);
  return Boolean(access?.permissions.includes(permission));
}

export async function assertCanManageRole(actor: { id: string; email: string }, targetUserId: string, roleId: string) {
  const access = await getAdminAccess(actor);
  if (!access?.permissions.includes("roles.manage")) throw new Error("Not authorized to manage roles");
  const [target] = await db.select({ id: users.id, email: users.email }).from(users).where(eq(users.id, targetUserId)).limit(1);
  if (!target || !allowlisted(target.email)) throw new Error("Target user is not an administrator");
  const [role] = await db.select().from(adminRoles).where(eq(adminRoles.id, roleId)).limit(1);
  if (!role) throw new Error("Role not found");
  if (target.id === actor.id && role.key !== "super_admin") return { target, role }; // self-demotion is allowed via revoke only
  return { target, role };
}

export async function revokeRole(actor: { id: string; email: string }, assignmentId: string) {
  const access = await getAdminAccess(actor);
  if (!access?.permissions.includes("roles.manage")) throw new Error("Not authorized to manage roles");
  const [assignment] = await db.select().from(adminRoleAssignments).where(eq(adminRoleAssignments.id, assignmentId)).limit(1);
  if (!assignment || assignment.revokedAt) throw new Error("Assignment not found");
  const [role] = await db.select().from(adminRoles).where(eq(adminRoles.id, assignment.roleId)).limit(1);
  if (role?.key === "super_admin") {
    const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(adminRoleAssignments).where(and(eq(adminRoleAssignments.roleId, assignment.roleId), isNull(adminRoleAssignments.revokedAt)));
    if (count <= 1) throw new Error("Cannot remove the last Super Administrator");
  }
  await db.update(adminRoleAssignments).set({ revokedAt: new Date(), revokedBy: actor.email }).where(eq(adminRoleAssignments.id, assignmentId));
  await db.insert(adminAuditLogs).values({ actorEmail: actor.email, action: "admin.role.revoke", entity: "admin_role_assignment", entityId: assignmentId, before: { userId: assignment.userId, roleId: assignment.roleId }, reason: "Role revocation" });
}
