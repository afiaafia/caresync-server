import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i);

export const patientIdParamsSchema = z.object({ patientId: z.string().min(1).max(128) });
export const consultationParamsSchema = z.object({ appointmentId: objectId });
export const patientHistoryQuerySchema = z.object({
  patientId: z.string().min(1).max(128).optional(),
});

export const consultationSchema = z.object({
  consultationNotes: z.string().trim().min(1).max(5000),
  assessment: z.string().trim().max(2000).default(""),
  prescriptions: z
    .array(
      z.object({
        medicine: z.string().trim().min(1).max(120),
        instructions: z.string().trim().min(1).max(500),
      }),
    )
    .max(20)
    .default([]),
});

export type ConsultationInput = z.infer<typeof consultationSchema>;
