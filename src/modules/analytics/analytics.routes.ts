import { Router } from "express";

import { requireRole } from "../../middlewares/auth.js";
import {
  getAdminAnalytics,
  getOperatorAnalytics,
  getPublicSummary,
} from "./analytics.controller.js";

const router = Router();

router.get("/public", getPublicSummary);
router.get("/operator", requireRole("operator"), getOperatorAnalytics);
router.get("/admin", requireRole("admin"), getAdminAnalytics);

export default router;
