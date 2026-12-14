# Admin control-plane inventory

## Route inventory

The machine-readable registry is `src/lib/admin/route-registry.ts`, generated from actual `src/app` page/route files and manually extended for the control-plane, roles, receipts and admin PDF routes.

Verified count at this milestone: **98 routes**.

| Access | Count |
|---|---:|
| Admin | 48 |
| Customer | 39 |
| System | 5 |
| Public | 5 |
| Internal | 1 |

Test coverage is not asserted by the registry; it records `null` where no direct coverage was established.

## Roles and permissions

Six system roles and 22 permissions are defined in `src/lib/admin/rbac-definitions.ts`. Server enforcement is in `src/lib/admin/rbac.ts` and `src/lib/admin-access.ts`.

System roles are refreshed from code on every RBAC initialization so deployed roles cannot silently drift from the permission policy.

## Actions

Nine registered actions in `route-registry.ts` cover provider checks, tracking, reconciliation, webhook retry, statement supersession, receipt reissue, stale-document recovery, feature changes and role assignment/revocation.

## Known gaps

- High-risk two-person approval workflow is not implemented.
- Several legacy admin pages and read APIs still require only base `admin.access`; their mutation endpoints have specific permission checks where implemented.
- The registry is an inspection surface, not a route editor.
- Per-control coverage is not exhaustive; Playwright covers primary customer and admin workflows.

## RBAC implementation (2026 security milestone)

- Six system roles and 22 granular permissions.
- `admin_roles`, `admin_role_assignments`; unique active assignment per user/role.
- First allowlisted administrator bootstraps Super Administrator only when no active assignment exists.
- Last active Super Administrator cannot be revoked.
- Role management requires `roles.manage`; role assignment target must be on the deployment admin allowlist.
- Specific document, provider, finance, webhook, tracking, feature and pricing operations enforce dedicated permissions.
- Mutating API requests use the central same-origin check.
- Admin mutations remain audited.

## Pending approval gap

Two-person high-risk approval is **not implemented**. High-risk actions currently require an authorized permission, explicit confirmation/reason and audit, but not a second approver. This is a known blocker against the full acceptance criteria.
