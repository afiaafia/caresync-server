import type { RequestHandler } from "express";
import { Types } from "mongoose";

import { env } from "../../config/env.js";
import { AppError } from "../../lib/errors.js";
import AppointmentModel from "../appointments/models/appointment.model.js";
import DoctorModel, {
  APPROVED_DOCTOR_FILTER,
} from "../doctors/models/doctor.model.js";
import PaymentTransactionModel from "./payment.model.js";
import { isValidProviderPayment } from "./provider-validation.js";
import type {
  InitiatePaymentInput,
  PaymentListQuery,
} from "./payment.validation.js";

const gatewayBase = env.SSLCOMMERZ_SANDBOX
  ? "https://sandbox.sslcommerz.com"
  : "https://securepay.sslcommerz.com";

const callbackBase = (env.PAYMENT_CALLBACK_URL ?? env.BETTER_AUTH_URL).replace(
  /\/+$/,
  "",
);

const frontendResult = (res: Parameters<RequestHandler>[1], status: string, id?: string) => {
  const result = new URL("/payments/result", env.CLIENT_URL);
  result.searchParams.set("status", status);
  if (id) result.searchParams.set("paymentId", id);
  res.redirect(303, result.toString());
};

const providerResult = (
  req: Parameters<RequestHandler>[0],
  res: Parameters<RequestHandler>[1],
  status: string,
  paymentId?: string,
  valid = true,
) => {
  if (req.path === "/callback/ipn") {
    res.status(valid ? 200 : 400).json({
      success: valid,
      data: { status, paymentId },
    });
    return;
  }
  frontendResult(res, status, paymentId);
};

const doctorForOperator = async (userId: string, email?: string | null) =>
  DoctorModel.findOne({
    ...(email ? { $or: [{ userId }, { email }] } : { userId }),
    ...APPROVED_DOCTOR_FILTER,
  })
    .select("_id")
    .lean();

export const initiatePayment: RequestHandler = async (req, res, next) => {
  let claimedPaymentId: Types.ObjectId | undefined;
  const patientId = req.authSession?.user.id;

  try {
    if (!patientId) {
      next(new AppError(401, "Authentication required"));
      return;
    }
    if (!env.SSLCOMMERZ_STORE_ID || !env.SSLCOMMERZ_STORE_PASSWORD) {
      next(new AppError(503, "Online payments are not configured on this server"));
      return;
    }

    const input = res.locals.validated as InitiatePaymentInput;
    const appointment = await AppointmentModel.findOne({
      _id: input.appointmentId,
      patientId,
      status: "booked",
      startsAt: { $gt: new Date() },
    })
      .select("doctor paymentStatus consultationFee consultationMode")
      .lean();
    if (!appointment) {
      next(new AppError(404, "Upcoming appointment not found"));
      return;
    }

    if (appointment.paymentStatus === "pending" || appointment.paymentStatus === "paid") {
      next(
        new AppError(
          409,
          appointment.paymentStatus === "paid"
            ? "This appointment has already been paid"
            : "A payment is already in progress for this appointment",
        ),
      );
      return;
    }

    const doctor = await DoctorModel.findOne({
      _id: appointment.doctor,
      isActive: true,
      ...APPROVED_DOCTOR_FILTER,
    })
      .select("firstName lastName consultationFee")
      .lean();
    const amount = appointment.consultationFee ?? doctor?.consultationFee;
    if (!doctor || amount === undefined || amount <= 0) {
      next(new AppError(409, "This appointment is not eligible for online payment"));
      return;
    }

    const paymentId = new Types.ObjectId();
    const tranId = `CS${paymentId.toHexString()}`;
    const claimed = await AppointmentModel.updateOne(
      {
        _id: appointment._id,
        patientId,
        status: "booked",
        paymentStatus: { $in: [null, "unpaid", "failed", "cancelled"] },
      },
      { $set: { paymentStatus: "pending", paymentId } },
    );
    if (claimed.modifiedCount !== 1) {
      next(new AppError(409, "Appointment payment state changed; refresh and try again"));
      return;
    }
    claimedPaymentId = paymentId;

    const payment = await PaymentTransactionModel.create({
      _id: paymentId,
      appointmentId: appointment._id,
      patientId,
      doctorId: doctor._id,
      tranId,
      amount: Number(amount.toFixed(2)),
      currency: "BDT",
      status: "pending",
    });

    const form = new URLSearchParams({
      store_id: env.SSLCOMMERZ_STORE_ID,
      store_passwd: env.SSLCOMMERZ_STORE_PASSWORD,
      total_amount: payment.amount.toFixed(2),
      currency: "BDT",
      tran_id: tranId,
      success_url: `${callbackBase}/api/payments/callback/success`,
      fail_url: `${callbackBase}/api/payments/callback/failure`,
      cancel_url: `${callbackBase}/api/payments/callback/cancel`,
      ipn_url: `${callbackBase}/api/payments/callback/ipn`,
      cus_name: req.authSession?.user.name || req.authSession?.user.email || "CareSync patient",
      cus_email: req.authSession?.user.email ?? "",
      cus_phone: input.phone,
      cus_add1: input.address,
      cus_city: input.city,
      cus_postcode: input.postalCode,
      cus_country: "Bangladesh",
      shipping_method: "NO",
      product_name: `${appointment.consultationMode === "online" ? "Online" : "In-person"} consultation with Dr. ${doctor.firstName} ${doctor.lastName}`,
      product_category: "Healthcare",
      product_profile: "general",
      num_of_item: "1",
    });

    const gatewayResponse = await fetch(
      `${gatewayBase}/gwprocess/v4/api.php`,
      {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: form,
        signal: AbortSignal.timeout(15_000),
      },
    );
    const responseText = await gatewayResponse.text();
    let response: unknown;
    try {
      response = JSON.parse(responseText) as unknown;
    } catch {
      throw new AppError(502, "Payment provider returned an invalid response");
    }
    const gatewayUrl =
      typeof response === "object" && response !== null && "GatewayPageURL" in response
        ? response.GatewayPageURL
        : undefined;
    if (
      !gatewayResponse.ok ||
      typeof gatewayUrl !== "string" ||
      !gatewayUrl ||
      new URL(gatewayUrl).protocol !== "https:" ||
      !["sandbox.sslcommerz.com", "securepay.sslcommerz.com"].includes(new URL(gatewayUrl).hostname)
    ) {
      throw new AppError(502, "Payment provider could not start checkout");
    }

    res.status(201).json({
      success: true,
      data: {
        paymentId: payment.id,
        gatewayUrl,
        amount: payment.amount,
        currency: payment.currency,
      },
    });
  } catch (error) {
    if (claimedPaymentId && patientId) {
      await Promise.all([
        PaymentTransactionModel.updateOne(
          { _id: claimedPaymentId, status: "pending" },
          { $set: { status: "failed", failureCode: "initiation_failed" } },
        ),
        AppointmentModel.updateOne(
          { paymentId: claimedPaymentId, patientId, paymentStatus: "pending" },
          { $set: { paymentStatus: "failed" } },
        ),
      ]);
    }
    next(error);
  }
};

const updateCallbackState = async (
  body: Record<string, unknown>,
  status: "failed" | "cancelled",
  res: Parameters<RequestHandler>[1],
) => {
  const tranId = typeof body.tran_id === "string" ? body.tran_id : "";
  const payment = tranId
    ? await PaymentTransactionModel.findOneAndUpdate(
        { tranId, status: "pending" },
        { $set: { status, failureCode: status } },
        { returnDocument: "after" },
      )
    : null;
  if (payment) {
    await AppointmentModel.updateOne(
      { _id: payment.appointmentId, paymentId: payment._id, paymentStatus: "pending" },
      { $set: { paymentStatus: status } },
    );
  }
  frontendResult(res, status, payment?.id);
};

export const handlePaymentFailure: RequestHandler = async (req, res, next) => {
  try {
    const body =
      typeof req.body === "object" && req.body !== null
        ? (req.body as Record<string, unknown>)
        : {};
    await updateCallbackState(body, "failed", res);
  } catch (error) {
    next(error);
  }
};

export const handlePaymentCancellation: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const body =
      typeof req.body === "object" && req.body !== null
        ? (req.body as Record<string, unknown>)
        : {};
    await updateCallbackState(body, "cancelled", res);
  } catch (error) {
    next(error);
  }
};

export const handleSandboxPayment: RequestHandler = async (req, res, next) => {
  try {
    const patientId = req.authSession?.user.id;
    const appointmentIdParam = req.params.appointmentId;
    const appointmentId = typeof appointmentIdParam === "string" ? appointmentIdParam : "";
    const status = typeof req.body?.status === "string" ? req.body.status : "";
    if (!patientId) throw new AppError(401, "Authentication required");
    if (!Types.ObjectId.isValid(appointmentId)) throw new AppError(400, "Invalid appointment");
    if (!["success", "failed", "cancelled"].includes(status)) throw new AppError(400, "Invalid sandbox status");

    const appointment = await AppointmentModel.findOne({
      _id: new Types.ObjectId(appointmentId),
      patientId,
      status: "booked",
    }).lean();
    if (!appointment) throw new AppError(404, "Upcoming appointment not found");

    let payment = appointment.paymentId
      ? await PaymentTransactionModel.findById(appointment.paymentId)
      : null;
    if (!payment) {
      const doctor = await DoctorModel.findById(appointment.doctor).select("firstName lastName consultationFee").lean();
      const amount = appointment.consultationFee ?? doctor?.consultationFee;
      if (!doctor || amount === undefined || amount <= 0) throw new AppError(409, "This appointment is not eligible for payment");
      const paymentId = new Types.ObjectId();
      payment = await PaymentTransactionModel.create({
        _id: paymentId,
        appointmentId: appointment._id,
        patientId,
        doctorId: doctor._id,
        tranId: `CS-SBX-${paymentId.toHexString()}`,
        amount: Number(amount.toFixed(2)),
        currency: "BDT",
        status: "pending",
      });
      await AppointmentModel.updateOne({ _id: appointment._id, patientId }, { $set: { paymentId } });
    }

    if (status === "success") {
      payment.status = "paid";
      payment.providerValidationId = "CARESYNC-SANDBOX";
      payment.providerTransactionId = `SANDBOX-${payment.tranId}`;
      payment.paidAt = new Date();
      await payment.save();
      await AppointmentModel.updateOne({ _id: appointment._id, patientId }, { $set: { paymentStatus: "paid" } });
    } else {
      payment.status = status;
      payment.failureCode = status;
      await payment.save();
      await AppointmentModel.updateOne({ _id: appointment._id, patientId }, { $set: { paymentStatus: status } });
    }

    res.status(200).json({ success: true, data: { paymentId: payment.id, status } });
  } catch (error) {
    next(error);
  }
};

export const handlePaymentSuccess: RequestHandler = async (req, res, next) => {
  try {
    if (!env.SSLCOMMERZ_STORE_ID || !env.SSLCOMMERZ_STORE_PASSWORD) {
      if (req.path === "/callback/ipn") {
        res.status(503).json({ success: false, message: "Payments are not configured" });
      } else {
        frontendResult(res, "unavailable");
      }
      return;
    }
    const body =
      typeof req.body === "object" && req.body !== null
        ? (req.body as Record<string, unknown>)
        : {};
    const tranId = typeof body.tran_id === "string" ? body.tran_id : "";
    const validationId = typeof body.val_id === "string" ? body.val_id : "";
    const payment = tranId
      ? await PaymentTransactionModel.findOne({ tranId })
      : null;
    if (!payment || !validationId) {
      providerResult(req, res, "failed", payment?.id, false);
      return;
    }
    if (payment.status === "paid") {
      providerResult(req, res, "success", payment.id);
      return;
    }
    if (
      !["pending", "failed", "cancelled", "verification_failed"].includes(
        payment.status,
      )
    ) {
      providerResult(req, res, payment.status, payment.id, false);
      return;
    }

    const validationUrl = new URL(
      `${gatewayBase}/validator/api/validationserverAPI.php`,
    );
    validationUrl.searchParams.set("val_id", validationId);
    validationUrl.searchParams.set("store_id", env.SSLCOMMERZ_STORE_ID);
    validationUrl.searchParams.set(
      "store_passwd",
      env.SSLCOMMERZ_STORE_PASSWORD,
    );
    validationUrl.searchParams.set("format", "json");
    const validationResponse = await fetch(validationUrl, {
      signal: AbortSignal.timeout(15_000),
    });
    const validationText = await validationResponse.text();
    let validation: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(validationText);
      if (typeof parsed !== "object" || parsed === null) throw new Error();
      validation = parsed as Record<string, unknown>;
    } catch {
      providerResult(req, res, "failed", payment.id, false);
      return;
    }

    const valid =
      validationResponse.ok &&
      isValidProviderPayment(validation, {
        tranId: payment.tranId,
        amount: payment.amount,
        currency: payment.currency,
      });
    if (!valid) {
      providerResult(req, res, "failed", payment.id, false);
      return;
    }

    const updated = await PaymentTransactionModel.findOneAndUpdate(
      {
        _id: payment._id,
        status: { $in: ["pending", "failed", "cancelled", "verification_failed"] },
      },
      {
        $set: {
          status: "paid",
          providerValidationId: validationId,
          providerTransactionId:
            typeof validation.bank_tran_id === "string"
              ? validation.bank_tran_id
              : "",
          paidAt: new Date(),
        },
      },
      { returnDocument: "after" },
    );
    if (updated) {
      await AppointmentModel.updateOne(
        {
          _id: payment.appointmentId,
          paymentId: payment._id,
          paymentStatus: { $in: ["pending", "failed", "cancelled"] },
        },
        { $set: { paymentStatus: "paid" } },
      );
    }

    const current = updated ?? (await PaymentTransactionModel.findById(payment._id));
    providerResult(
      req,
      res,
      current?.status === "paid" ? "success" : "failed",
      payment.id,
      current?.status === "paid",
    );
  } catch (error) {
    next(error);
  }
};

export const getPayment: RequestHandler = async (req, res, next) => {
  try {
    const session = req.authSession;
    const { paymentId } = res.locals.validatedParams as { paymentId: string };
    if (!session) {
      next(new AppError(401, "Authentication required"));
      return;
    }
    let filter: Record<string, unknown> = { _id: paymentId };
    if (session.user.role === "user") {
      filter.patientId = session.user.id;
    } else if (session.user.role === "operator") {
      const doctor = await doctorForOperator(session.user.id, session.user.email);
      if (!doctor) {
        next(new AppError(403, "An approved doctor profile is required"));
        return;
      }
      filter.doctorId = doctor._id;
    } else if (session.user.role !== "admin") {
      next(new AppError(403, "Insufficient permissions"));
      return;
    }

    const payment = await PaymentTransactionModel.findOne(filter)
      .select("-providerValidationId")
      .populate("appointmentId", "startsAt status")
      .populate("doctorId", "firstName lastName")
      .lean();
    if (!payment) {
      next(new AppError(404, "Payment not found"));
      return;
    }
    res.status(200).json({ success: true, data: payment });
  } catch (error) {
    next(error);
  }
};

export const listPayments: RequestHandler = async (req, res, next) => {
  try {
    const session = req.authSession;
    if (!session) {
      next(new AppError(401, "Authentication required"));
      return;
    }
    const query = res.locals.validated as PaymentListQuery;
    const filter: Record<string, unknown> = query.status
      ? { status: query.status }
      : {};
    if (session.user.role === "user") {
      filter.patientId = session.user.id;
    } else if (session.user.role === "operator") {
      const doctor = await doctorForOperator(session.user.id, session.user.email);
      if (!doctor) {
        next(new AppError(403, "An approved doctor profile is required"));
        return;
      }
      filter.doctorId = doctor._id;
    } else if (session.user.role !== "admin") {
      next(new AppError(403, "Insufficient permissions"));
      return;
    }

    const [data, total] = await Promise.all([
      PaymentTransactionModel.find(filter)
        .select("-providerValidationId")
        .populate("appointmentId", "startsAt status")
        .populate("doctorId", "firstName lastName")
        .sort({ createdAt: -1 })
        .skip((query.page - 1) * query.limit)
        .limit(query.limit)
        .lean(),
      PaymentTransactionModel.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        pages: Math.ceil(total / query.limit),
      },
    });
  } catch (error) {
    next(error);
  }
};
