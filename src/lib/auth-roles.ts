import { admin } from "better-auth/plugins/admin";
import {
  adminAc,
  defaultAc,
  userAc,
} from "better-auth/plugins/admin/access";

export const AUTH_ROLES = ["user", "operator", "admin"] as const;
export type AuthRole = (typeof AUTH_ROLES)[number];

export const DEFAULT_AUTH_ROLE: AuthRole = "user";
export const ADMIN_AUTH_ROLE: AuthRole = "admin";

export const isAuthRole = (value: unknown): value is AuthRole =>
  typeof value === "string" &&
  AUTH_ROLES.some((role) => role === value);

export const authRolePlugin = admin({
  defaultRole: DEFAULT_AUTH_ROLE,
  adminRoles: [ADMIN_AUTH_ROLE],
  roles: {
    admin: adminAc,
    operator: defaultAc.newRole({}),
    user: userAc,
  },
});
