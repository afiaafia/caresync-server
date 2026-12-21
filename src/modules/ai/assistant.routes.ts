import { Router } from "express";

import { requireRole } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { getSymptomAssessment } from "./assistant.controller.js";
import { symptomAssessmentSchema } from "./assistant.validation.js";

const router = Router();

router.post(
  "/assess",
  requireRole("user"),
  validate(symptomAssessmentSchema),
  getSymptomAssessment,
);

export default router;
