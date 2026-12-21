import { z } from "zod";

const isoDateTime = z.iso.datetime();
const objectId = z.string().regex(/^[a-f\d]{24}$/i);

export const createSlotSchema = z.object({
  startsAt: isoDateTime,
  endsAt: isoDateTime,
  consultationFee: z.number().finite().min(0).optional(),
  mode: z.enum(["online", "in_person"]).optional(),
});

export const updateSlotSchema = z
  .object({
    startsAt: isoDateTime.optional(),
    endsAt: isoDateTime.optional(),
    consultationFee: z.number().finite().min(0).optional(),
    mode: z.enum(["online", "in_person"]).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one slot time must be provided",
  });

export const slotIdParamsSchema = z.object({ slotId: objectId });

export const slotAvailabilityQuerySchema = z
  .object({
    doctorId: objectId.optional(),
    from: isoDateTime.optional(),
    to: isoDateTime.optional(),
    page: z.coerce.number().int().min(1).max(100_000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .refine(
    ({ from, to }) =>
      from === undefined || to === undefined || new Date(from) < new Date(to),
    { path: ["to"], message: "to must be later than from" },
  );

export type CreateSlotInput = z.infer<typeof createSlotSchema>;
export type UpdateSlotInput = z.infer<typeof updateSlotSchema>;
export type SlotAvailabilityQuery = z.infer<
  typeof slotAvailabilityQuerySchema
>;
