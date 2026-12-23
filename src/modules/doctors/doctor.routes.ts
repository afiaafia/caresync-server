import express from "express";
import { Router } from "express";

import { requireRole } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { listPublicDoctorAvailability } from "../slots/slot.controller.js";
import {
  approveDoctorRegistration,
  ensureOwnDoctorProfileController,
  getFeaturedDoctors,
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
import {
  getDoctorDocument,
  uploadDoctorDocument,
} from "./upload.controller.js";
import { getOperatorAnalytics } from "../analytics/analytics.controller.js";
import {
  getDemoDoctor,
  getFeaturedDemoDoctors,
  listDemoDoctors,
} from "./demo-doctor.controller.js";
import {
  doctorDocumentParamsSchema,
  doctorDocumentQuerySchema,
} from "./document.validation.js";

const router = Router();

router.get("/demo/featured", getFeaturedDemoDoctors);
router.get(
  "/demo",
  validate(doctorListQuerySchema, "query"),
  listDemoDoctors,
);
router.get(
  "/demo/:doctorId",
  validate(doctorIdParamsSchema, "params"),
  getDemoDoctor,
);
router.get("/featured", getFeaturedDoctors);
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
router.get("/me/analytics", requireRole("operator"), getOperatorAnalytics);
router.post("/me/ensure", requireRole("operator"), ensureOwnDoctorProfileController);
router.post(
  "/me/documents",
  requireRole("user", "operator"),
  express.raw({ type: "application/octet-stream", limit: "5mb" }),
  validate(doctorDocumentQuerySchema, "query"),
  uploadDoctorDocument,
);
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
  "/:doctorId/documents/:documentId",
  requireRole("user", "operator", "admin"),
  validate(doctorDocumentParamsSchema, "params"),
  getDoctorDocument,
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
