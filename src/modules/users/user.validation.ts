import { z } from "zod";

export const updateUserProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    image: z.url().max(2048).nullable().optional(),
    phone: z.string().trim().min(5).max(32).nullable().optional(),
    dateOfBirth: z.iso.date().nullable().optional(),
    gender: z
      .enum(["female", "male", "non-binary", "prefer_not_to_say"])
      .nullable()
      .optional(),
    address: z.string().trim().max(300).nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one profile field must be provided",
  });

export type UpdateUserProfileInput = z.infer<
  typeof updateUserProfileSchema
>;
