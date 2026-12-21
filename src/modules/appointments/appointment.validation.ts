import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i);

export const bookAppointmentSchema = z.object({
  slotId: objectId,
  reason: z.string().trim().max(1000).optional(),
});

export const appointmentIdParamsSchema = z.object({
  appointmentId: objectId,
});

export const appointmentListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(["booked", "in_progress", "cancelled", "completed"]).optional(),
});

export const cancelAppointmentSchema = z.object({
  reason: z.string().trim().max(500).optional(),
}).default({});

export const updateAppointmentStatusSchema = z.object({
  status: z.enum(["cancelled", "in_progress", "completed"]),
  reason: z.string().trim().max(500).optional(),
});

export const rateAppointmentSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  review: z.string().trim().max(1000).default(""),
  publishReview: z.boolean().default(false),
});

export type BookAppointmentInput = z.infer<typeof bookAppointmentSchema>;
export type AppointmentListQuery = z.infer<
  typeof appointmentListQuerySchema
>;
export type UpdateAppointmentStatusInput = z.infer<
  typeof updateAppointmentStatusSchema
>;
export type RateAppointmentInput = z.infer<typeof rateAppointmentSchema>;
