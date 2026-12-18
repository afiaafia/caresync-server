import { Router } from "express";

import { requireRole } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import {
  bookAppointment,
  cancelOwnAppointment,
  getAppointment,
  listAppointments,
  updateAppointmentStatus,
} from "./appointment.controller.js";
import {
  appointmentIdParamsSchema,
  appointmentListQuerySchema,
  bookAppointmentSchema,
  cancelAppointmentSchema,
  updateAppointmentStatusSchema,
} from "./appointment.validation.js";

const router = Router();

router.post(
  "/",
  requireRole("user"),
  validate(bookAppointmentSchema),
  bookAppointment,
);
router.get(
  "/",
  requireRole("user", "operator", "admin"),
  validate(appointmentListQuerySchema, "query"),
  listAppointments,
);
router.get(
  "/:appointmentId",
  requireRole("user", "operator", "admin"),
  validate(appointmentIdParamsSchema, "params"),
  getAppointment,
);
router.patch(
  "/:appointmentId/cancel",
  requireRole("user"),
  validate(appointmentIdParamsSchema, "params"),
  validate(cancelAppointmentSchema),
  cancelOwnAppointment,
);
router.patch(
  "/:appointmentId/status",
  requireRole("operator", "admin"),
  validate(appointmentIdParamsSchema, "params"),
  validate(updateAppointmentStatusSchema),
  updateAppointmentStatus,
);

export default router;
