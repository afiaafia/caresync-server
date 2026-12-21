import { z } from "zod";

export const doctorDocumentQuerySchema = z.object({
  kind: z.enum(["license", "identity", "certificate"]),
});

export const doctorDocumentParamsSchema = z.object({
  doctorId: z.string().regex(/^[a-f\d]{24}$/i),
  documentId: z.string().regex(/^[a-f\d]{24}$/i),
});

export type DoctorDocumentKind = z.infer<
  typeof doctorDocumentQuerySchema
>["kind"];
