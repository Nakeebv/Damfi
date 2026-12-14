export const PERMISSIONS = [
  "admin.access",
  "system.view", "features.manage", "providers.view", "providers.check",
  "finance.view", "finance.reconcile", "finance.fees", "finance.withdrawals", "finance.approve",
  "webhooks.view", "webhooks.retry", "tracking.run",
  "documents.view", "documents.recover", "documents.reissue",
  "users.view", "compliance.view",
  "security.manage", "roles.manage", "audit.view",
] as const;
export type Permission = typeof PERMISSIONS[number];

export const ROLE_DEFINITIONS = [
  { key: "super_admin", name: "Super Administrator", permissions: ["*"] },
  { key: "operations", name: "Operations Administrator", permissions: ["admin.access", "system.view", "providers.view", "providers.check", "webhooks.view", "webhooks.retry", "tracking.run", "finance.view", "finance.reconcile", "documents.view", "documents.recover", "audit.view"] },
  { key: "finance", name: "Finance Administrator", permissions: ["admin.access", "finance.view", "finance.reconcile", "finance.fees", "finance.withdrawals", "finance.approve", "documents.view", "documents.reissue", "providers.view", "audit.view"] },
  { key: "compliance", name: "Compliance Administrator", permissions: ["admin.access", "users.view", "compliance.view", "finance.view", "documents.view", "audit.view"] },
  { key: "support", name: "Support Administrator", permissions: ["admin.access", "users.view", "documents.view", "finance.view", "audit.view"] },
  { key: "auditor", name: "Read-only Auditor", permissions: ["admin.access", "system.view", "providers.view", "finance.view", "documents.view", "audit.view"] },
] as const;

export function effectivePermissions(roleKeys: string[]): Permission[] {
  const allowed = new Set<Permission>();
  for (const key of roleKeys) {
    const role = ROLE_DEFINITIONS.find((candidate) => candidate.key === key);
    for (const permission of role?.permissions ?? []) {
      if (permission === "*") PERMISSIONS.forEach((item) => allowed.add(item));
      else allowed.add(permission as Permission);
    }
  }
  return [...allowed];
}

export function roleHasPermission(roleKey: string, permission: Permission): boolean {
  return effectivePermissions([roleKey]).includes(permission);
}
