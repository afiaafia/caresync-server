import { z } from "zod";

export const doctorRegistrationSchema = z.object({
  firstName: z.string().trim().min(2).max(80),
  lastName: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(5).max(32),
  licenseNumber: z.string().trim().min(1).max(64),
  specialization: z.string().trim().min(2).max(120),
  departmentId: z.string().regex(/^[a-f\d]{24}$/i),
  yearsOfExperience: z.number().int().min(0).max(80).default(0),
  consultationFee: z.number().finite().min(0),
  bio: z.string().trim().max(1000).optional(),
  location: z.string().trim().max(200).optional(),
});

export const doctorIdParamsSchema = z.object({
  doctorId: z.string().regex(/^[a-f\d]{24}$/i),
});

export const doctorListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(100_000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    q: z.string().trim().max(100).optional(),
    department: z.string().trim().min(1).max(100).optional(),
    minFee: z.coerce.number().finite().min(0).optional(),
    maxFee: z.coerce.number().finite().min(0).optional(),
    location: z.string().trim().max(100).optional(),
    sort: z
      .enum([
        "name_asc",
        "fee_asc",
        "fee_desc",
        "experience_desc",
        "newest",
      ])
      .default("name_asc"),
  })
  .refine(
    ({ minFee, maxFee }) =>
      minFee === undefined || maxFee === undefined || minFee <= maxFee,
    { path: ["maxFee"], message: "maxFee must be greater than or equal to minFee" },
  );

const doctorProfileFields = {
  firstName: z.string().trim().min(2).max(80),
  lastName: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(5).max(32),
  specialization: z.string().trim().min(2).max(120),
  departmentId: z.string().regex(/^[a-f\d]{24}$/i),
  yearsOfExperience: z.number().int().min(0).max(80),
  consultationFee: z.number().finite().min(0),
  bio: z.string().trim().max(1000),
  location: z.string().trim().max(200),
};

export const updateDoctorProfileSchema = z
  .object({
    firstName: doctorProfileFields.firstName.optional(),
    lastName: doctorProfileFields.lastName.optional(),
    phone: doctorProfileFields.phone.optional(),
    specialization: doctorProfileFields.specialization.optional(),
    departmentId: doctorProfileFields.departmentId.optional(),
    yearsOfExperience: doctorProfileFields.yearsOfExperience.optional(),
    consultationFee: doctorProfileFields.consultationFee.optional(),
    bio: doctorProfileFields.bio.optional(),
    location: doctorProfileFields.location.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one Doctor profile field must be provided",
  });

export type DoctorRegistrationInput = z.infer<
  typeof doctorRegistrationSchema
>;
export type DoctorListQuery = z.infer<typeof doctorListQuerySchema>;
export type UpdateDoctorProfileInput = z.infer<
  typeof updateDoctorProfileSchema
>;
