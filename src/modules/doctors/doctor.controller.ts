import { fromNodeHeaders } from "better-auth/node";
import type { RequestHandler } from "express";
import { Types, type HydratedDocument } from "mongoose";

import DepartmentModel from "../departments/models/department.model.js";
import { getAuth } from "../../lib/auth.js";
import { AppError } from "../../lib/errors.js";
import DoctorModel, {
  VERIFIED_DOCTOR_FILTER,
  type Doctor,
} from "./models/doctor.model.js";
import type {
  DoctorListQuery,
  DoctorRegistrationInput,
  UpdateDoctorProfileInput,
} from "./doctor.validation.js";

const publicDoctorFields =
  "firstName lastName specialization department yearsOfExperience consultationFee bio location";

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const doctorSort = {
  name_asc: { lastName: 1, firstName: 1 },
  fee_asc: { consultationFee: 1, lastName: 1 },
  fee_desc: { consultationFee: -1, lastName: 1 },
  experience_desc: { yearsOfExperience: -1, lastName: 1 },
  newest: { createdAt: -1 },
} as const;

export const listDoctors: RequestHandler = async (_req, res, next) => {
  try {
    const query = res.locals.validated as DoctorListQuery;
    const filterConditions: Record<string, unknown>[] = [
      VERIFIED_DOCTOR_FILTER,
    ];
    const filter: Record<string, unknown> = {
      isActive: true,
      $and: filterConditions,
    };

    if (query.q) {
      const search = new RegExp(escapeRegex(query.q), "i");
      filterConditions.push({
        $or: [
          { firstName: search },
          { lastName: search },
          { specialization: search },
          { bio: search },
          { location: search },
        ],
      });
    }

    if (query.department) {
      if (Types.ObjectId.isValid(query.department)) {
        filter.department = new Types.ObjectId(query.department);
      } else {
        const department = await DepartmentModel.findOne({
          slug: query.department.toLowerCase(),
          isActive: true,
        }).select("_id");
        if (!department) {
          res.status(200).json({
            success: true,
            data: [],
            pagination: { page: query.page, limit: query.limit, total: 0, pages: 0 },
          });
          return;
        }
        filter.department = department._id;
      }
    }

    if (query.minFee !== undefined || query.maxFee !== undefined) {
      filter.consultationFee = {
        ...(query.minFee === undefined ? {} : { $gte: query.minFee }),
        ...(query.maxFee === undefined ? {} : { $lte: query.maxFee }),
      };
    }
    if (query.location) {
      filter.location = new RegExp(escapeRegex(query.location), "i");
    }

    const [doctors, total] = await Promise.all([
      DoctorModel.find(filter)
        .select(publicDoctorFields)
        .populate("department", "name slug")
        .sort(doctorSort[query.sort])
        .skip((query.page - 1) * query.limit)
        .limit(query.limit)
        .lean(),
      DoctorModel.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: doctors,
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

export const getDoctor: RequestHandler = async (req, res, next) => {
  try {
    const { doctorId } = res.locals.validated as { doctorId: string };
    const doctor = await DoctorModel.findOne({
      _id: doctorId,
      isActive: true,
      ...VERIFIED_DOCTOR_FILTER,
    })
      .select(publicDoctorFields)
      .populate("department", "name slug")
      .lean();

    if (!doctor) {
      next(new AppError(404, "Doctor not found"));
      return;
    }

    res.status(200).json({ success: true, data: doctor });
  } catch (error) {
    next(error);
  }
};

export const getOwnDoctorProfile: RequestHandler = async (req, res, next) => {
  try {
    const userId = req.authSession?.user.id;
    if (!userId) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    const profile = await DoctorModel.findOne({ userId }).populate(
      "department",
      "name slug",
    );

    if (!profile) {
      next(new AppError(404, "Doctor profile not found"));
      return;
    }

    res.status(200).json({ success: true, data: profile });
  } catch (error) {
    next(error);
  }
};

const updateDoctorProfile = async (
  doctor: HydratedDocument<Doctor>,
  input: UpdateDoctorProfileInput,
) => {
  const { departmentId, ...fields } = input;

  if (departmentId) {
    const department = await DepartmentModel.exists({
      _id: new Types.ObjectId(departmentId),
      isActive: true,
    });
    if (!department) {
      throw new AppError(400, "Selected department is not available");
    }
    doctor.department = new Types.ObjectId(departmentId);
  }

  Object.assign(doctor, fields);
  await doctor.save();
  return doctor;
};

export const updateOwnDoctorProfile: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const userId = req.authSession?.user.id;
    if (!userId) {
      next(new AppError(401, "Authentication required"));
      return;
    }
    const input = res.locals.validated as UpdateDoctorProfileInput;
    const doctor = await DoctorModel.findOne({
      userId,
      isActive: true,
      ...VERIFIED_DOCTOR_FILTER,
    });
    if (!doctor) {
      next(new AppError(404, "Doctor profile not found"));
      return;
    }

    const updated = await updateDoctorProfile(doctor, input);
    res.status(200).json({
      success: true,
      message: "Doctor profile updated",
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

export const updateDoctorProfileAsAdmin: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const { doctorId } = res.locals.validatedParams as { doctorId: string };
    const input = res.locals.validated as UpdateDoctorProfileInput;
    const doctor = await DoctorModel.findById(doctorId);
    if (!doctor) {
      next(new AppError(404, "Doctor profile not found"));
      return;
    }

    const updated = await updateDoctorProfile(doctor, input);
    res.status(200).json({
      success: true,
      message: "Doctor profile updated",
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

export const registerDoctor: RequestHandler = async (req, res, next) => {
  try {
    const session = req.authSession;
    if (!session) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    const registration = res.locals.validated as DoctorRegistrationInput;
    const { departmentId, bio, location, ...doctorFields } = registration;
    const department = await DepartmentModel.exists({
      _id: new Types.ObjectId(departmentId),
      isActive: true,
    });

    if (!department) {
      next(new AppError(400, "Selected department is not available"));
      return;
    }

    const existingRegistration = await DoctorModel.exists({
      $or: [{ userId: session.user.id }, { email: session.user.email }],
    });
    if (existingRegistration) {
      next(new AppError(409, "A Doctor registration already exists"));
      return;
    }

    const doctor = await DoctorModel.create({
      ...doctorFields,
      ...(bio === undefined ? {} : { bio }),
      ...(location === undefined ? {} : { location }),
      email: session.user.email,
      department: new Types.ObjectId(departmentId),
      userId: session.user.id,
      registrationStatus: "pending",
      verificationStatus: "pending",
      isActive: false,
    });

    res.status(201).json({
      success: true,
      message: "Doctor registration submitted for approval",
      data: {
        id: doctor.id,
        registrationStatus: doctor.registrationStatus,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const listPendingDoctorRegistrations: RequestHandler = async (
  _req,
  res,
  next,
) => {
  try {
    const registrations = await DoctorModel.find({
      registrationStatus: "pending",
    })
      .sort({ createdAt: 1 })
      .limit(100)
      .lean();

    res.status(200).json({
      success: true,
      data: registrations,
    });
  } catch (error) {
    next(error);
  }
};

export const approveDoctorRegistration: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const { doctorId } = res.locals.validatedParams as {
      doctorId: string;
    };
    const doctor = await DoctorModel.findOneAndUpdate(
      {
        _id: doctorId,
        registrationStatus: "pending",
        verificationStatus: "pending",
        userId: { $exists: true, $ne: null },
      },
      {
        $set: {
          registrationStatus: "approved",
          verificationStatus: "pending",
          isActive: false,
        },
      },
      { returnDocument: "after" },
    );

    if (!doctor?.userId) {
      const exists = await DoctorModel.exists({ _id: doctorId });
      next(
        new AppError(
          exists ? 409 : 404,
          exists
            ? "Doctor registration cannot be approved"
            : "Doctor registration not found",
        ),
      );
      return;
    }

    const headers = fromNodeHeaders(req.headers);
    try {
      await getAuth().api.setRole({
        headers,
        body: { userId: doctor.userId, role: "operator" },
      });

      const approved = await DoctorModel.findOneAndUpdate(
        {
          _id: doctor._id,
          userId: doctor.userId,
          registrationStatus: "approved",
          verificationStatus: "pending",
        },
        {
          $set: {
            verificationStatus: "verified",
            isActive: true,
          },
        },
        { returnDocument: "after", runValidators: true },
      );

      if (!approved) {
        throw new AppError(409, "Doctor registration is no longer pending");
      }

      res.status(200).json({
        success: true,
        message: "Doctor registration approved",
        data: {
          id: approved.id,
          registrationStatus: approved.registrationStatus,
        },
      });
    } catch (error) {
      try {
        await getAuth().api.setRole({
          headers,
          body: { userId: doctor.userId, role: "user" },
        });
        const restored = await DoctorModel.updateOne(
          {
            _id: doctor._id,
            registrationStatus: "approved",
            verificationStatus: "pending",
          },
          {
            $set: {
              registrationStatus: "pending",
              verificationStatus: "pending",
              isActive: false,
            },
          },
        );
        if (restored.modifiedCount !== 1) {
          throw new Error("Doctor approval profile rollback failed");
        }
      } catch (rollbackError) {
        next(
          new AggregateError(
            [error, rollbackError],
            "Doctor approval failed and role rollback was unsuccessful",
          ),
        );
        return;
      }

      next(error);
    }
  } catch (error) {
    next(error);
  }
};

export const rejectDoctorRegistration: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const { doctorId } = res.locals.validated as { doctorId: string };
    const doctor = await DoctorModel.findOneAndUpdate(
      {
        _id: doctorId,
        registrationStatus: "pending",
        verificationStatus: "pending",
        userId: { $exists: true, $ne: null },
      },
      {
        $set: {
          registrationStatus: "rejected",
          verificationStatus: "rejected",
          isActive: false,
        },
      },
      { returnDocument: "after" },
    );

    if (!doctor?.userId) {
      next(new AppError(404, "Pending Doctor registration not found"));
      return;
    }

    const headers = fromNodeHeaders(req.headers);
    try {
      await getAuth().api.setRole({
        headers,
        body: { userId: doctor.userId, role: "user" },
      });
    } catch (error) {
      const restored = await DoctorModel.updateOne(
        {
          _id: doctor._id,
          registrationStatus: "rejected",
          verificationStatus: "rejected",
        },
        {
          $set: {
            registrationStatus: "pending",
            verificationStatus: "pending",
            isActive: false,
          },
        },
      );
      if (restored.modifiedCount !== 1) {
        next(
          new AggregateError(
            [error, new Error("Doctor rejection rollback failed")],
            "Doctor rejection failed and profile rollback was unsuccessful",
          ),
        );
        return;
      }
      throw error;
    }

    res.status(200).json({
      success: true,
      message: "Doctor registration rejected",
      data: {
        id: doctor.id,
        registrationStatus: doctor.registrationStatus,
        verificationStatus: doctor.verificationStatus,
      },
    });
  } catch (error) {
    next(error);
  }
};
