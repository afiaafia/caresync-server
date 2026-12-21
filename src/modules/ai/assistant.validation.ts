import { z } from "zod";

export const symptomAssessmentSchema = z.object({
  symptoms: z.string().trim().min(5).max(2000),
  duration: z.string().trim().max(120).optional(),
  age: z.coerce.number().int().min(0).max(120).optional(),
});

export type SymptomAssessmentInput = z.infer<
  typeof symptomAssessmentSchema
>;
