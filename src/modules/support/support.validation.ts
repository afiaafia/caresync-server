import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i);

export const createSupportTicketSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.email().max(254),
  subject: z.string().trim().min(3).max(120),
  message: z.string().trim().min(10).max(5000),
});

export const supportTicketListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(["open", "in_progress", "resolved"]).optional(),
});

export const supportTicketParamsSchema = z.object({ ticketId: objectId });

export const updateSupportTicketSchema = z.object({
  status: z.enum(["open", "in_progress", "resolved"]),
});

export type CreateSupportTicketInput = z.infer<typeof createSupportTicketSchema>;
export type SupportTicketListQuery = z.infer<typeof supportTicketListQuerySchema>;
