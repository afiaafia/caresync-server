import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i);

export const initiatePaymentSchema = z.object({
  appointmentId: objectId,
  phone: z.string().trim().min(7).max(32),
  address: z.string().trim().min(3).max(180),
  city: z.string().trim().min(2).max(80),
  postalCode: z.string().trim().min(2).max(16),
});

export const paymentIdParamsSchema = z.object({ paymentId: objectId });

export const paymentListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z
    .enum(["pending", "paid", "failed", "cancelled", "verification_failed"])
    .optional(),
});

export type InitiatePaymentInput = z.infer<typeof initiatePaymentSchema>;
export type PaymentListQuery = z.infer<typeof paymentListQuerySchema>;
