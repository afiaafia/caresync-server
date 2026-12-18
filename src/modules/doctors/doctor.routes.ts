import { Router } from "express";

import { requireRole } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { listPublicDoctorAvailability } from "../slots/slot.controller.js";
import {
  approveDoctorRegistration,
  getDoctor,
  getOwnDoctorProfile,
  listDoctors,
  listPendingDoctorRegistrations,
  rejectDoctorRegistration,
  registerDoctor,
  updateDoctorProfileAsAdmin,
  updateOwnDoctorProfile,
} from "./doctor.controller.js";
import {
  doctorIdParamsSchema,
  doctorListQuerySchema,
  doctorRegistrationSchema,
  updateDoctorProfileSchema,
} from "./doctor.validation.js";
import { slotAvailabilityQuerySchema } from "../slots/slot.validation.js";

const router = Router();

router.get("/", validate(doctorListQuerySchema, "query"), listDoctors);
router.post(
  "/registrations",
  requireRole("user"),
  validate(doctorRegistrationSchema),
  registerDoctor,
);
router.get(
  "/registrations/pending",
  requireRole("admin"),
  listPendingDoctorRegistrations,
);
router.post(
  "/registrations/:doctorId/approve",
  requireRole("admin"),
  validate(doctorIdParamsSchema, "params"),
  approveDoctorRegistration,
);
router.post(
  "/registrations/:doctorId/reject",
  requireRole("admin"),
  validate(doctorIdParamsSchema, "params"),
  rejectDoctorRegistration,
);
router.get("/me", requireRole("operator"), getOwnDoctorProfile);
router.patch(
  "/me",
  requireRole("operator"),
  validate(updateDoctorProfileSchema),
  updateOwnDoctorProfile,
);
router.patch(
  "/:doctorId",
  requireRole("admin"),
  validate(doctorIdParamsSchema, "params"),
  validate(updateDoctorProfileSchema),
  updateDoctorProfileAsAdmin,
);
router.get(
  "/:doctorId/slots",
  validate(doctorIdParamsSchema, "params"),
  validate(slotAvailabilityQuerySchema, "query"),
  listPublicDoctorAvailability,
);
router.get(
  "/:doctorId",
  validate(doctorIdParamsSchema, "params"),
  getDoctor,
);

export default router;
