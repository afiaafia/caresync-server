import { Router } from "express";

import { requireRole } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import {
  getPatientHistory,
  upsertConsultation,
} from "./medical-record.controller.js";
import {
  consultationParamsSchema,
  consultationSchema,
  patientHistoryQuerySchema,
} from "./medical-record.validation.js";

const router = Router();

router.get(
  "/",
  requireRole("user", "operator", "admin"),
  validate(patientHistoryQuerySchema, "query"),
  getPatientHistory,
);
router.put(
  "/appointments/:appointmentId/consultation",
  requireRole("operator"),
  validate(consultationParamsSchema, "params"),
  validate(consultationSchema),
  upsertConsultation,
);

export default router;
