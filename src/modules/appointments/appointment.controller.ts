import type { RequestHandler } from "express";
import { Types } from "mongoose";

import { AppError } from "../../lib/errors.js";
import AppointmentModel from "./models/appointment.model.js";
import SlotModel from "../slots/models/slot.model.js";
import DoctorModel, {
  APPROVED_DOCTOR_FILTER,
} from "../doctors/models/doctor.model.js";
import type {
  AppointmentListQuery,
  BookAppointmentInput,
  RateAppointmentInput,
  UpdateAppointmentStatusInput,
} from "./appointment.validation.js";

const activeDoctorForOperator = (userId: string, email?: string | null) =>
  DoctorModel.findOne({
    ...(email ? { $or: [{ userId }, { email }] } : { userId }),
    isActive: true,
    ...APPROVED_DOCTOR_FILTER,
  }).select("_id");

const accessFilter = async (
  role: string | null | undefined,
  userId: string | null | undefined,
  email?: string | null,
): Promise<Record<string, unknown> | null> => {
  if (!userId) return null;
  if (role === "admin") return {};
  if (role === "user") return { patientId: userId };
  if (role === "operator") {
    const doctor = await activeDoctorForOperator(userId, email);
    return doctor ? { doctor: doctor._id } : null;
  }
  return null;
};

const releaseSlot = async (
  slotId: Types.ObjectId,
  patientId: string,
): Promise<boolean> => {
  const result = await SlotModel.updateOne(
    { _id: slotId, status: "booked", bookedBy: patientId },
    {
      $set: { status: "available" },
      $unset: { bookedBy: 1 },
    },
  );
  return result.modifiedCount === 1;
};

const releaseAppointmentSlot = async (
  appointmentId: Types.ObjectId | string,
  slotId: Types.ObjectId,
  patientId: string,
): Promise<void> => {
  let releaseError: unknown;
  try {
    if (await releaseSlot(slotId, patientId)) return;
  } catch (error) {
    releaseError = error;
  }

  const stillReserved = await SlotModel.exists({
    _id: slotId,
    status: "booked",
    bookedBy: patientId,
  });
  if (!releaseError && !stillReserved) return;

  try {
    const restored = await AppointmentModel.updateOne(
      { _id: appointmentId, status: "cancelled" },
      {
        $set: { status: "booked" },
        $unset: { cancellationReason: 1 },
      },
    );
    if (restored.modifiedCount !== 1) {
      throw new Error("Appointment cancellation rollback failed");
    }
  } catch (rollbackError) {
    throw new AggregateError(
      releaseError
        ? [releaseError, rollbackError]
        : [new AppError(409, "Appointment slot could not be released"), rollbackError],
      "Appointment cancellation could not be rolled back safely",
    );
  }

  if (releaseError) throw releaseError;
  throw new AppError(409, "Appointment slot could not be released");
};

export const bookAppointment: RequestHandler = async (req, res, next) => {
  let claimedSlotId: Types.ObjectId | undefined;
  const patientId = req.authSession?.user.id;

  try {
    if (!patientId) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    const { slotId, reason } = res.locals.validated as BookAppointmentInput;
    const slot = await SlotModel.findById(slotId)
      .select("doctor startsAt endsAt status consultationFee mode")
      .lean();
    if (!slot) {
      next(new AppError(404, "Slot not found"));
      return;
    }

    const doctor = await DoctorModel.findOne({
      _id: slot.doctor,
      isDemo: { $ne: true },
      isActive: true,
      ...APPROVED_DOCTOR_FILTER,
    }).select("consultationFee");
    if (!doctor) {
      next(new AppError(409, "Doctor is not available for booking"));
      return;
    }

    const claimedSlot = await SlotModel.findOneAndUpdate(
      {
        _id: slot._id,
        status: "available",
        startsAt: { $gt: new Date() },
      },
      { $set: { status: "booked", bookedBy: patientId } },
      { returnDocument: "after" },
    );
    if (!claimedSlot) {
      next(new AppError(409, "Slot is no longer available"));
      return;
    }
    claimedSlotId = claimedSlot._id;

    const appointment = await AppointmentModel.create({
      patientId,
      doctor: claimedSlot.doctor,
      slot: claimedSlot._id,
      startsAt: claimedSlot.startsAt,
      endsAt: claimedSlot.endsAt,
      consultationFee:
        claimedSlot.consultationFee ?? doctor.consultationFee,
      consultationMode: claimedSlot.mode ?? "in_person",
      ...(reason === undefined ? {} : { reason }),
      status: "booked",
    });
    claimedSlotId = undefined;

    res.status(201).json({
      success: true,
      message: "Appointment booked",
      data: appointment,
    });
  } catch (error) {
    if (claimedSlotId && patientId) {
      try {
        const released = await releaseSlot(claimedSlotId, patientId);
        if (!released) {
          next(
            new AggregateError(
              [error, new Error("Slot reservation rollback failed")],
              "Appointment creation failed and the slot reservation could not be released",
            ),
          );
          return;
        }
      } catch (rollbackError) {
        next(
          new AggregateError(
            [error, rollbackError],
            "Appointment creation failed and the slot reservation rollback errored",
          ),
        );
        return;
      }
    }
    next(error);
  }
};

export const listAppointments: RequestHandler = async (req, res, next) => {
  try {
    const session = req.authSession;
    if (!session) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    const access = await accessFilter(
      session.user.role,
      session.user.id,
      session.user.email,
    );
    if (!access) {
      next(new AppError(403, "Insufficient permissions"));
      return;
    }

    const query = res.locals.validated as AppointmentListQuery;
    const filter = {
      ...access,
      ...(query.status ? { status: query.status } : {}),
    };
    const [appointments, total] = await Promise.all([
      AppointmentModel.find(filter)
        .populate("doctor", "firstName lastName specialization location")
        .populate("slot", "startsAt endsAt status")
        .sort({ startsAt: -1 })
        .skip((query.page - 1) * query.limit)
        .limit(query.limit)
        .lean(),
      AppointmentModel.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: appointments,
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

export const getAppointment: RequestHandler = async (req, res, next) => {
  try {
    const session = req.authSession;
    if (!session) {
      next(new AppError(401, "Authentication required"));
      return;
    }
    const access = await accessFilter(
      session.user.role,
      session.user.id,
      session.user.email,
    );
    if (!access) {
      next(new AppError(403, "Insufficient permissions"));
      return;
    }

    const { appointmentId } = res.locals.validatedParams as {
      appointmentId: string;
    };
    const appointment = await AppointmentModel.findOne({
      _id: appointmentId,
      ...access,
    })
      .populate("doctor", "firstName lastName specialization location")
      .populate("slot", "startsAt endsAt status")
      .lean();

    if (!appointment) {
      next(new AppError(404, "Appointment not found"));
      return;
    }
    res.status(200).json({ success: true, data: appointment });
  } catch (error) {
    next(error);
  }
};

export const cancelOwnAppointment: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const patientId = req.authSession?.user.id;
    if (!patientId) {
      next(new AppError(401, "Authentication required"));
      return;
    }
    const { appointmentId } = res.locals.validatedParams as {
      appointmentId: string;
    };
    const { reason } = res.locals.validatedBody as { reason?: string };
    const appointment = await AppointmentModel.findOneAndUpdate(
      {
        _id: appointmentId,
        patientId,
        status: "booked",
        paymentStatus: { $nin: ["pending", "paid"] },
        startsAt: { $gt: new Date() },
      },
      {
        $set: {
          status: "cancelled",
          ...(reason ? { cancellationReason: reason } : {}),
        },
      },
      { returnDocument: "after" },
    );
    if (!appointment) {
      const exists = await AppointmentModel.exists({
        _id: appointmentId,
        patientId,
      });
      next(
        new AppError(
          exists ? 409 : 404,
          exists
            ? "Appointment cannot be cancelled while a payment is pending or paid"
            : "Appointment not found",
        ),
      );
      return;
    }

    await releaseAppointmentSlot(
      appointment._id,
      appointment.slot,
      patientId,
    );

    res.status(200).json({
      success: true,
      message: "Appointment cancelled",
      data: appointment,
    });
  } catch (error) {
    next(error);
  }
};

export const updateAppointmentStatus: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const session = req.authSession;
    if (!session) {
      next(new AppError(401, "Authentication required"));
      return;
    }
    const access = await accessFilter(
      session.user.role,
      session.user.id,
      session.user.email,
    );
    if (!access) {
      next(new AppError(403, "Insufficient permissions"));
      return;
    }

    const { appointmentId } = res.locals.validatedParams as {
      appointmentId: string;
    };
    const input = res.locals.validatedBody as UpdateAppointmentStatusInput;
    const now = new Date();
    const allowedCurrentStatuses: ("booked" | "in_progress")[] =
      input.status === "completed" ? ["booked", "in_progress"] : ["booked"];
    const appointment = await AppointmentModel.findOneAndUpdate(
      {
        _id: appointmentId,
        status: { $in: allowedCurrentStatuses },
        paymentStatus:
          input.status === "cancelled"
            ? { $nin: ["pending", "paid"] as const }
            : { $ne: "pending" as const },
        ...(input.status === "in_progress" ? { startsAt: { $lte: now } } : {}),
        ...(input.status === "completed" ? { endsAt: { $lte: now } } : {}),
        ...access,
      },
      {
        $set: {
          status: input.status,
          ...(input.reason ? { cancellationReason: input.reason } : {}),
        },
      },
      { returnDocument: "after" },
    );
    if (!appointment) {
      const exists = await AppointmentModel.exists({
        _id: appointmentId,
        ...access,
      });
      const message = !exists
        ? "Appointment not found"
        : input.status === "in_progress"
          ? "Appointment cannot start before its scheduled time or while payment is pending"
          : input.status === "completed"
            ? "Appointment can be completed only after its scheduled end and payment confirmation"
            : "Appointment is no longer active or cannot be cancelled";
      next(
        new AppError(
          exists ? 409 : 404,
          message,
        ),
      );
      return;
    }

    if (input.status === "cancelled") {
      await releaseAppointmentSlot(
        appointmentId,
        appointment.slot,
        appointment.patientId,
      );
    }

    res.status(200).json({
      success: true,
      message: `Appointment ${input.status}`,
      data: appointment,
    });
  } catch (error) {
    next(error);
  }
};

export const rateAppointment: RequestHandler = async (req, res, next) => {
  try {
    const patientId = req.authSession?.user.id;
    if (!patientId) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    const { appointmentId } = res.locals.validatedParams as {
      appointmentId: string;
    };
    const { rating, review, publishReview } = res.locals.validatedBody as RateAppointmentInput;
    const appointment = await AppointmentModel.findOneAndUpdate(
      {
        _id: appointmentId,
        patientId,
        status: "completed",
        patientRating: { $exists: false },
      },
      {
        $set: {
          patientRating: rating,
          patientReview: review,
          publishReview: Boolean(publishReview && review),
        },
      },
      { returnDocument: "after", runValidators: true },
    );

    if (!appointment) {
      const exists = await AppointmentModel.exists({
        _id: appointmentId,
        patientId,
      });
      next(
        new AppError(
          exists ? 409 : 404,
          exists
            ? "Only completed appointments can be rated once"
            : "Appointment not found",
        ),
      );
      return;
    }

    res.status(200).json({
      success: true,
      message: "Appointment rating saved",
      data: appointment,
    });
  } catch (error) {
    next(error);
  }
};
