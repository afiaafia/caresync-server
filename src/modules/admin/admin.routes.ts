import { Router } from "express";

import { requireRole } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import {
  listUsers,
  updateUserRole,
  updateUserSuspension,
} from "./admin.controller.js";
import {
  adminUserParamsSchema,
  adminUsersQuerySchema,
  updateUserRoleSchema,
  updateUserSuspensionSchema,
} from "./admin.validation.js";

const router = Router();

router.get(
  "/users",
  requireRole("admin"),
  validate(adminUsersQuerySchema, "query"),
  listUsers,
);
router.patch(
  "/users/:userId/role",
  requireRole("admin"),
  validate(adminUserParamsSchema, "params"),
  validate(updateUserRoleSchema),
  updateUserRole,
);
router.patch(
  "/users/:userId/suspension",
  requireRole("admin"),
  validate(adminUserParamsSchema, "params"),
  validate(updateUserSuspensionSchema),
  updateUserSuspension,
);

export default router;
