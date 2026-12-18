import { Router } from "express";

import { requireAuth } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { getOwnUserProfile, updateOwnUserProfile } from "./user.controller.js";
import { updateUserProfileSchema } from "./user.validation.js";

const router = Router();

router.get("/me", requireAuth, getOwnUserProfile);
router.patch(
  "/me",
  requireAuth,
  validate(updateUserProfileSchema),
  updateOwnUserProfile,
);

export default router;
