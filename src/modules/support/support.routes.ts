import { Router } from "express";

import { requireRole } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import {
  createSupportTicket,
  listSupportTickets,
  updateSupportTicket,
} from "./support.controller.js";
import {
  createSupportTicketSchema,
  supportTicketListQuerySchema,
  supportTicketParamsSchema,
  updateSupportTicketSchema,
} from "./support.validation.js";

const router = Router();

router.post(
  "/tickets",
  validate(createSupportTicketSchema),
  createSupportTicket,
);
router.get(
  "/tickets",
  requireRole("admin"),
  validate(supportTicketListQuerySchema, "query"),
  listSupportTickets,
);
router.patch(
  "/tickets/:ticketId",
  requireRole("admin"),
  validate(supportTicketParamsSchema, "params"),
  validate(updateSupportTicketSchema),
  updateSupportTicket,
);

export default router;
