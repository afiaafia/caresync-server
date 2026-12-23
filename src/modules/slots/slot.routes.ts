import { Router } from "express";

import { requireRole } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import {
  createSlot,
  deleteSlot,
  listOwnSlots,
  listOwnSlotAvailability,
  updateSlot,
} from "./slot.controller.js";
import {
  createSlotSchema,
  slotAvailabilityQuerySchema,
  slotIdParamsSchema,
  updateSlotSchema,
} from "./slot.validation.js";

const router = Router();

router.get(
  "/availability",
  requireRole("operator"),
  validate(slotAvailabilityQuerySchema, "query"),
  listOwnSlotAvailability,
);
router.get("/me", requireRole("operator"), listOwnSlots);
router.get("/mine", requireRole("operator"), listOwnSlots);
router.post(
  "/",
  requireRole("operator"),
  validate(createSlotSchema),
  createSlot,
);
router.patch(
  "/:slotId",
  requireRole("operator"),
  validate(slotIdParamsSchema, "params"),
  validate(updateSlotSchema),
  updateSlot,
);
router.delete(
  "/:slotId",
  requireRole("operator"),
  validate(slotIdParamsSchema, "params"),
  deleteSlot,
);

export default router;
