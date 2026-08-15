import { DomainError } from "./errors";
import type {
  Actor,
  Permission,
  PermissionContext,
  UserRole,
} from "./types";

const employeePermissions = new Set<Permission>([
  "view_own_attendance",
  "edit_own_attendance",
  "submit_own_request",
  "submit_monthly",
]);

const departmentManagerPermissions = new Set<Permission>([
  ...employeePermissions,
  "view_department_attendance",
  "edit_other_attendance",
  "approve_requests",
  "approve_monthly",
  "close_monthly",
  "reopen_monthly",
  "manage_employees",
  "view_audit_logs",
  "export_attendance",
]);

const managerPermissions = new Set<Permission>([
  ...departmentManagerPermissions,
  "view_all_attendance",
  "manage_departments",
  "manage_work_patterns",
]);

const hrPermissions = new Set<Permission>(managerPermissions);
const systemAdminPermissions = new Set<Permission>(managerPermissions);

const permissionsByRole: Readonly<Record<UserRole, ReadonlySet<Permission>>> = {
  employee: employeePermissions,
  department_manager: departmentManagerPermissions,
  manager: managerPermissions,
  hr: hrPermissions,
  system_admin: systemAdminPermissions,
};

const ownOnlyPermissions = new Set<Permission>([
  "view_own_attendance",
  "edit_own_attendance",
  "submit_own_request",
  "submit_monthly",
]);

const departmentScopedPermissions = new Set<Permission>([
  "view_department_attendance",
  "edit_other_attendance",
  "approve_requests",
  "approve_monthly",
  "close_monthly",
  "reopen_monthly",
  "manage_employees",
]);

const writeAttendancePermissions = new Set<Permission>([
  "edit_own_attendance",
  "edit_other_attendance",
]);

export function can(
  role: UserRole,
  permission: Permission,
  context: PermissionContext = {},
): boolean {
  if (!permissionsByRole[role].has(permission)) return false;

  if (writeAttendancePermissions.has(permission) && context.isLocked) return false;

  if (ownOnlyPermissions.has(permission)) {
    if (
      context.actorUserId !== undefined &&
      context.targetUserId !== undefined &&
      context.actorUserId !== context.targetUserId
    ) {
      return false;
    }
  }

  if (role === "department_manager" && departmentScopedPermissions.has(permission)) {
    return (
      context.actorDepartmentId !== undefined &&
      context.targetDepartmentId !== undefined &&
      context.actorDepartmentId === context.targetDepartmentId
    );
  }

  return true;
}
export function canActor(
  actor: Actor,
  permission: Permission,
  context: Omit<PermissionContext, "actorUserId" | "actorDepartmentId"> = {},
): boolean {
  return can(actor.role, permission, {
    ...context,
    actorUserId: actor.id,
    actorDepartmentId: actor.departmentId,
  });
}

export function assertCan(
  actor: Actor,
  permission: Permission,
  context: Omit<PermissionContext, "actorUserId" | "actorDepartmentId"> = {},
): void {
  if (!canActor(actor, permission, context)) {
    throw new DomainError(
      context.isLocked ? "MONTH_LOCKED" : "FORBIDDEN",
      `Role ${actor.role} cannot perform ${permission}.`,
    );
  }
}

export function isAdministrativeRole(role: UserRole): boolean {
  return role !== "employee";
}
