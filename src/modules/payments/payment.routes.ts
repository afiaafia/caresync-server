import { Router } from "express";

import { requireAuth, requireRole } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import {
  getPayment,
  handleSandboxPayment,
  handlePaymentCancellation,
  handlePaymentFailure,
  handlePaymentSuccess,
  initiatePayment,
  listPayments,
} from "./payment.controller.js";
import {
  initiatePaymentSchema,
  paymentIdParamsSchema,
  paymentListQuerySchema,
} from "./payment.validation.js";

const router = Router();

router.post(
  "/",
  requireRole("user"),
  validate(initiatePaymentSchema),
  initiatePayment,
);
router.get(
  "/",
  requireRole("user", "operator", "admin"),
  validate(paymentListQuerySchema, "query"),
  listPayments,
);
router.get(
  "/:paymentId",
  requireRole("user", "operator", "admin"),
  validate(paymentIdParamsSchema, "params"),
  getPayment,
);

router.post("/callback/success", handlePaymentSuccess);
router.post("/callback/ipn", handlePaymentSuccess);
router.post("/callback/failure", handlePaymentFailure);
router.post("/callback/cancel", handlePaymentCancellation);
router.post("/sandbox/:appointmentId", requireRole("user"), handleSandboxPayment);

export default router;
