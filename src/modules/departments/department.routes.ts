import express from "express";
import { Router } from "express";

import { requireRole } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import {
  createDepartment,
  deleteDepartment,
  getDepartment,
  listAllDepartments,
  listDepartments,
  updateDepartment,
  uploadDepartmentImage,
} from "./department.controller.js";
import {
  createDepartmentSchema,
  departmentIdParamsSchema,
  departmentListQuerySchema,
  updateDepartmentSchema,
} from "./department.validation.js";

const router = Router();

router.get(
  "/",
  validate(departmentListQuerySchema, "query"),
  listDepartments,
);
router.get(
  "/admin",
  requireRole("admin"),
  validate(departmentListQuerySchema, "query"),
  listAllDepartments,
);
router.post(
  "/",
  requireRole("admin"),
  validate(createDepartmentSchema),
  createDepartment,
);
router.get(
  "/:departmentId",
  validate(departmentIdParamsSchema, "params"),
  getDepartment,
);
router.patch(
  "/:departmentId",
  requireRole("admin"),
  validate(departmentIdParamsSchema, "params"),
  validate(updateDepartmentSchema),
  updateDepartment,
);
router.post(
  "/:departmentId/image",
  requireRole("admin"),
  express.raw({ type: "application/octet-stream", limit: "5mb" }),
  validate(departmentIdParamsSchema, "params"),
  uploadDepartmentImage,
);
router.delete(
  "/:departmentId",
  requireRole("admin"),
  validate(departmentIdParamsSchema, "params"),
  deleteDepartment,
);

export default router;
