import { z } from "zod";

const departmentFields = {
  name: z.string().trim().min(2).max(100),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().trim().max(500).optional(),
  isActive: z.boolean(),
};

export const departmentIdParamsSchema = z.object({
  departmentId: z.string().trim().min(1).max(100),
});

export const departmentListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createDepartmentSchema = z.object({
  name: departmentFields.name,
  slug: departmentFields.slug,
  description: departmentFields.description,
});

export const updateDepartmentSchema = z
  .object({
    name: departmentFields.name.optional(),
    slug: departmentFields.slug.optional(),
    description: departmentFields.description,
    isActive: departmentFields.isActive.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one department field must be provided",
  });

export type CreateDepartmentInput = z.infer<typeof createDepartmentSchema>;
export type UpdateDepartmentInput = z.infer<typeof updateDepartmentSchema>;
