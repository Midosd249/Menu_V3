import type { Role } from "@/lib/menu/types";

export type Permission =
  | "menu.read"
  | "menu.write"
  | "settings.read"
  | "settings.write"
  | "team.read"
  | "team.write"
  | "orders.read"
  | "orders.write"
  | "analytics.read";

const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  owner: new Set([
    "menu.read", "menu.write", "settings.read", "settings.write",
    "team.read", "team.write", "orders.read", "orders.write", "analytics.read",
  ]),
  admin: new Set([
    "menu.read", "menu.write", "settings.read", "settings.write",
    "orders.read", "orders.write", "analytics.read",
  ]),
  editor: new Set(["menu.read", "menu.write"]),
  staff: new Set(["menu.read"]),
  // Support roles are trimmed by construction: no team, ever. Billing and
  // workspace deletion have no permission here and are blocked separately.
  support_view: new Set(["menu.read", "settings.read", "orders.read", "analytics.read"]),
  support_edit: new Set(["menu.read", "menu.write", "settings.read", "settings.write", "orders.read", "orders.write", "analytics.read"]),
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

export function requirePermission(role: Role, permission: Permission): void {
  if (!hasPermission(role, permission)) throw new Error(`Forbidden: ${permission}`);
}

export function canWriteMenu(role: Role): boolean { return hasPermission(role, "menu.write"); }
export function isSupportRole(role: Role): boolean { return role === "support_view" || role === "support_edit"; }
export function canWriteSettings(role: Role): boolean { return hasPermission(role, "settings.write"); }
export function canManageTeam(role: Role): boolean { return hasPermission(role, "team.write"); }
