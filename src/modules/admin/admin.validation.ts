import { z } from "zod";

export const adminUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional(),
});

export const adminUserParamsSchema = z.object({
  userId: z.string().trim().min(1).max(128),
});

export const updateUserRoleSchema = z.object({
  role: z.enum(["user", "operator", "admin"]),
});

export const updateUserSuspensionSchema = z.object({
  suspended: z.boolean(),
  reason: z.string().trim().max(500).optional(),
});

export type AdminUsersQuery = z.infer<typeof adminUsersQuerySchema>;
