import type { RequestHandler, Response } from "express";
import { Types } from "mongoose";

import { AppError } from "../../lib/errors.js";
import DoctorModel, {
  APPROVED_DOCTOR_FILTER,
} from "../doctors/models/doctor.model.js";
import SlotModel from "./models/slot.model.js";
import type {
  CreateSlotInput,
  SlotAvailabilityQuery,
  UpdateSlotInput,
} from "./slot.validation.js";
import { ensureOwnDoctorProfile } from "../doctors/ensure-own-profile.js";

const operatorDoctor = async (userId: string, email?: string | null, name?: string | null) => {
  const ensured = await ensureOwnDoctorProfile(userId, email, name);
  return DoctorModel.findOne({
    _id: ensured._id,
    ...(email ? { $or: [{ userId }, { email }] } : { userId }),
    isActive: true,
    ...APPROVED_DOCTOR_FILTER,
  }).select("_id consultationFee consultationModes");
};

const validateTimeRange = (startsAt: Date, endsAt: Date): void => {
  if (startsAt <= new Date()) {
    throw new AppError(400, "Slot must start in the future");
  }
  if (endsAt <= startsAt) {
    throw new AppError(400, "Slot end must be later than its start");
  }
};

const hasOverlap = async (
  doctorId: Types.ObjectId,
  startsAt: Date,
  endsAt: Date,
  excludeSlotId?: Types.ObjectId,
): Promise<boolean> => {
  const filter = {
    doctor: doctorId,
    status: { $in: ["available", "booked"] as const },
    startsAt: { $lt: endsAt },
    endsAt: { $gt: startsAt },
    ...(excludeSlotId ? { _id: { $ne: excludeSlotId } } : {}),
  };
  return Boolean(await SlotModel.exists(filter));
};

const respondWithAvailability = async (
  query: SlotAvailabilityQuery & { doctorId: string },
  res: Response,
): Promise<void> => {
  const doctor = await DoctorModel.findOne({
    _id: query.doctorId,
    isActive: true,
    ...APPROVED_DOCTOR_FILTER,
  }).select("_id");
  if (!doctor) {
    res.status(200).json({
      success: true,
      data: [],
      pagination: {
        page: query.page,
        limit: query.limit,
        total: 0,
        pages: 0,
      },
    });
    return;
  }

  const startsAt: Record<string, Date> = { $gt: new Date() };
  if (query.from) startsAt.$gte = new Date(query.from);
  if (query.to) startsAt.$lte = new Date(query.to);
  const filter = {
    doctor: doctor._id,
    status: "available" as const,
    startsAt,
  };
  const [slots, total] = await Promise.all([
    SlotModel.find(filter)
      .populate("doctor", "firstName lastName specialization location")
      .sort({ startsAt: 1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean(),
    SlotModel.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    data: slots,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      pages: Math.ceil(total / query.limit),
    },
  });
};

export const listOwnSlotAvailability: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ownDoctor = await operatorDoctor(
      req.authSession!.user.id,
      req.authSession!.user.email,
      req.authSession!.user.name,
    );
    if (!ownDoctor) {
      next(new AppError(404, "Doctor profile not found"));
      return;
    }

    const query = res.locals.validated as SlotAvailabilityQuery;
    if (
      query.doctorId &&
      !new Types.ObjectId(query.doctorId).equals(ownDoctor._id)
    ) {
      next(new AppError(403, "Operators can only view their own slots"));
      return;
    }
    await respondWithAvailability(
      { ...query, doctorId: ownDoctor._id.toString() },
      res,
    );
  } catch (error) {
    next(error);
  }
};

export const listPublicDoctorAvailability: RequestHandler = async (
  _req,
  res,
  next,
) => {
  try {
    const { doctorId } = res.locals.validatedParams as {
      doctorId: string;
    };
    const query = res.locals.validated as SlotAvailabilityQuery;
    await respondWithAvailability({ ...query, doctorId }, res);
  } catch (error) {
    next(error);
  }
};

export const listOwnSlots: RequestHandler = async (req, res, next) => {
  try {
    const doctor = await operatorDoctor(
      req.authSession!.user.id,
      req.authSession!.user.email,
      req.authSession!.user.name,
    );
    if (!doctor) {
      next(new AppError(404, "Doctor profile not found"));
      return;
    }
    const slots = await SlotModel.find({ doctor: doctor._id })
      .sort({ startsAt: 1 })
      .limit(200)
      .lean();
    res.status(200).json({ success: true, data: slots });
  } catch (error) {
    next(error);
  }
};

export const createSlot: RequestHandler = async (req, res, next) => {
  try {
    const doctor = await operatorDoctor(
      req.authSession!.user.id,
      req.authSession!.user.email,
      req.authSession!.user.name,
    );
    if (!doctor) {
      next(new AppError(404, "Doctor profile not found"));
      return;
    }

    const input = res.locals.validated as CreateSlotInput;
    const startsAt = new Date(input.startsAt);
    const endsAt = new Date(input.endsAt);
    validateTimeRange(startsAt, endsAt);
    const mode = input.mode ?? doctor.consultationModes?.[0] ?? "in_person";
    if (!(doctor.consultationModes ?? ["in_person"]).includes(mode)) {
      next(new AppError(400, "Selected consultation mode is not on your profile"));
      return;
    }

    if (await hasOverlap(doctor._id, startsAt, endsAt)) {
      next(new AppError(409, "Slot overlaps an existing Doctor slot"));
      return;
    }

    const slot = await SlotModel.create({
      doctor: doctor._id,
      startsAt,
      endsAt,
      consultationFee: input.consultationFee ?? doctor.consultationFee,
      mode,
    });
    res.status(201).json({
      success: true,
      message: "Slot created",
      data: slot,
    });
  } catch (error) {
    next(error);
  }
};

export const updateSlot: RequestHandler = async (req, res, next) => {
  try {
    const doctor = await operatorDoctor(
      req.authSession!.user.id,
      req.authSession!.user.email,
      req.authSession!.user.name,
    );
    if (!doctor) {
      next(new AppError(404, "Doctor profile not found"));
      return;
    }
    const { slotId } = res.locals.validatedParams as { slotId: string };
    const input = res.locals.validatedBody as UpdateSlotInput;
    const slot = await SlotModel.findOne({ _id: slotId, doctor: doctor._id });
    if (!slot) {
      next(new AppError(404, "Slot not found"));
      return;
    }
    if (slot.status !== "available") {
      next(new AppError(409, "Booked slots cannot be changed"));
      return;
    }

    const startsAt = input.startsAt ? new Date(input.startsAt) : slot.startsAt;
    const endsAt = input.endsAt ? new Date(input.endsAt) : slot.endsAt;
    validateTimeRange(startsAt, endsAt);
    if (
      input.mode &&
      !(doctor.consultationModes ?? ["in_person"]).includes(input.mode)
    ) {
      next(new AppError(400, "Selected consultation mode is not on your profile"));
      return;
    }
    if (await hasOverlap(doctor._id, startsAt, endsAt, slot._id)) {
      next(new AppError(409, "Slot overlaps an existing Doctor slot"));
      return;
    }

    const updated = await SlotModel.findOneAndUpdate(
      { _id: slot._id, doctor: doctor._id, status: "available" },
      {
        $set: {
          startsAt,
          endsAt,
          ...(input.consultationFee === undefined
            ? {}
            : { consultationFee: input.consultationFee }),
          ...(input.mode === undefined ? {} : { mode: input.mode }),
        },
      },
      { returnDocument: "after", runValidators: true },
    );
    if (!updated) {
      next(new AppError(409, "Slot is no longer available to update"));
      return;
    }

    res.status(200).json({
      success: true,
      message: "Slot updated",
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteSlot: RequestHandler = async (req, res, next) => {
  try {
    const doctor = await operatorDoctor(
      req.authSession!.user.id,
      req.authSession!.user.email,
      req.authSession!.user.name,
    );
    if (!doctor) {
      next(new AppError(404, "Doctor profile not found"));
      return;
    }
    const { slotId } = res.locals.validatedParams as { slotId: string };
    const result = await SlotModel.deleteOne({
      _id: slotId,
      doctor: doctor._id,
      status: "available",
    });
    if (result.deletedCount !== 1) {
      const exists = await SlotModel.exists({
        _id: slotId,
        doctor: doctor._id,
      });
      next(
        new AppError(
          exists ? 409 : 404,
          exists ? "Booked slots cannot be deleted" : "Slot not found",
        ),
      );
      return;
    }

    res.status(200).json({ success: true, message: "Slot deleted" });
  } catch (error) {
    next(error);
  }
};
