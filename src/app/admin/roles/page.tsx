import { desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { adminRoleAssignments, adminRoles, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { getAdminAccess } from "@/lib/admin/rbac";
import { requireAdmin } from "@/lib/admin-access";
import { notFound } from "next/navigation";
import { AdminAction } from "../circle/action-button";
import { RoleForm } from "./role-form";

export const dynamic = "force-dynamic";

export default async function RolesPage() {
  await requireAdmin();
  const actor = await getCurrentUser();
  if (!actor) notFound();
  const access = await getAdminAccess(actor);
  if (!access?.permissions.includes("roles.manage")) notFound();
  const [roles, assignments, members] = await Promise.all([
    db.select().from(adminRoles).orderBy(adminRoles.name),
    db.select({ assignment: adminRoleAssignments, email: users.email, role: adminRoles.name, roleKey: adminRoles.key }).from(adminRoleAssignments).innerJoin(users, eq(users.id, adminRoleAssignments.userId)).innerJoin(adminRoles, eq(adminRoles.id, adminRoleAssignments.roleId)).where(isNull(adminRoleAssignments.revokedAt)).orderBy(desc(adminRoleAssignments.assignedAt)),
    db.select({ id: users.id, email: users.email }).from(users).orderBy(users.email),
  ]);
  const allowlist = (process.env.DAMFI_ADMIN_EMAILS || process.env.DAMFI_INTERNAL_EMAILS || "").split(",").map((e) => e.trim().toLowerCase());
  const adminMembers = members.filter((m) => allowlist.includes(m.email.toLowerCase()));
  return (
    <div className="max-w-[88rem]">
      <div className="eyebrow">Security administration</div>
      <h1 className="mt-3 type-h1">Administrator roles</h1>
      <p className="mt-3 max-w-[62rem] text-[0.9375rem] leading-relaxed text-ink-muted">Roles grant explicit server-side permissions. The last Super Administrator cannot be removed, and only role managers can assign or revoke roles.</p>
      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)] p-4"><RoleForm members={adminMembers} roles={roles} /></section>
      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Role catalog</div>
        <div className="divide-y divide-[var(--line)]">{roles.map((role) => <div key={role.id} className="px-4 py-3"><div className="flex flex-wrap justify-between gap-2"><div className="text-[0.8125rem] font-medium">{role.name}</div><div className="font-mono text-[0.5625rem] text-ink-muted">{role.key}</div></div><div className="mt-1 break-words font-mono text-[0.625rem] text-ink-muted">{role.permissions.join(" · ")}</div></div>)}</div>
      </section>
      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Active assignments</div>
        <div className="overflow-x-auto"><table className="w-full min-w-[58rem] text-left text-[0.8125rem]"><thead className="border-b border-[var(--line)] text-ink-muted"><tr>{["Administrator", "Role", "Assigned by", "Assigned", "Action"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead><tbody className="divide-y divide-[var(--line)]">{assignments.map(({ assignment, email, role, roleKey }) => <tr key={assignment.id}><td className="p-3">{email}</td><td className="p-3">{role}<div className="font-mono text-[0.5625rem] text-ink-muted">{roleKey}</div></td><td className="p-3 text-[0.75rem]">{assignment.assignedBy}</td><td className="p-3 text-[0.6875rem] text-ink-muted">{assignment.assignedAt.toISOString().slice(0, 16).replace("T", " ")}</td><td className="p-3"><AdminAction label="Revoke" path="/api/admin/roles" body={{ action: "revoke", assignmentId: assignment.id }} confirmText="Revoke this administrator role?" reasonPrompt="Reason for role revocation" variant="outline" /></td></tr>)}</tbody></table>{!assignments.length ? <p className="p-4 text-[0.8125rem] text-ink-muted">No active role assignments.</p> : null}</div>
      </section>
    </div>
  );
}
