import express from "express";
import { Router } from "express";

import { requireAuth } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { uploadOwnAvatar } from "../doctors/upload.controller.js";
import { getOwnUserProfile, updateOwnUserProfile } from "./user.controller.js";
import { updateUserProfileSchema } from "./user.validation.js";

const router = Router();

router.get("/me", requireAuth, getOwnUserProfile);
router.post(
  "/me/avatar",
  requireAuth,
  express.raw({ type: "application/octet-stream", limit: "5mb" }),
  uploadOwnAvatar,
);
router.patch(
  "/me",
  requireAuth,
  validate(updateUserProfileSchema),
  updateOwnUserProfile,
);

export default router;
