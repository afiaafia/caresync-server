import { fromNodeHeaders } from "better-auth/node";
import type { RequestHandler } from "express";
import { Types, type HydratedDocument } from "mongoose";

import DepartmentModel from "../departments/models/department.model.js";
import { getAuth } from "../../lib/auth.js";
import { AppError } from "../../lib/errors.js";
import AppointmentModel from "../appointments/models/appointment.model.js";
import SlotModel from "../slots/models/slot.model.js";
import DoctorModel, {
  APPROVED_DOCTOR_FILTER,
  type Doctor,
} from "./models/doctor.model.js";
import type {
  DoctorListQuery,
  DoctorRegistrationInput,
  UpdateDoctorProfileInput,
} from "./doctor.validation.js";
import { ensureOwnDoctorProfile } from "./ensure-own-profile.js";

const publicDoctorFields =
  "firstName lastName specialization professionalTitle qualifications department licenseNumber yearsOfExperience consultationFee consultationModes clinicAffiliation languages bio location avatarUrl phone";

interface PublicDoctorRecord extends Record<string, unknown> {
  _id: Types.ObjectId;
  firstName: string;
  lastName: string;
  specialization: string;
  professionalTitle: string;
  qualifications: string[];
  department: { name: string; slug: string } | null;
  licenseNumber: string;
  yearsOfExperience: number;
  consultationFee: number;
  consultationModes: ("online" | "in_person")[];
  clinicAffiliation: string;
  languages: string[];
  bio: string;
  location: string;
  avatarUrl: string;
  phone: string;
  averageRating: number | null;
  ratingCount: number;
}

interface DoctorListAggregation {
  data: PublicDoctorRecord[];
  metadata: { total: number }[];
}

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const doctorSort = {
  name_asc: { lastName: 1, firstName: 1 },
  fee_asc: { consultationFee: 1, lastName: 1 },
  fee_desc: { consultationFee: -1, lastName: 1 },
  experience_desc: { yearsOfExperience: -1, lastName: 1 },
  rating_desc: { hasRatings: -1, averageRating: -1, lastName: 1 },
  rating_asc: { hasRatings: -1, averageRating: 1, lastName: 1 },
  newest: { createdAt: -1 },
} as const;

export const listDoctors: RequestHandler = async (_req, res, next) => {
  try {
    const query = res.locals.validated as DoctorListQuery;
    const filterConditions: Record<string, unknown>[] = [APPROVED_DOCTOR_FILTER];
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
          {
            $expr: {
              $regexMatch: {
                input: { $concat: ["$firstName", " ", "$lastName"] },
                regex: escapeRegex(query.q),
                options: "i",
              },
            },
          },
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

    const [result] = await DoctorModel.aggregate<DoctorListAggregation>([
      { $match: filter },
      {
        $lookup: {
          from: AppointmentModel.collection.name,
          let: { doctorId: "$_id" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$doctor", "$$doctorId"] },
                    { $eq: ["$status", "completed"] },
                    { $isNumber: "$patientRating" },
                  ],
                },
              },
            },
            {
              $group: {
                _id: null,
                averageRating: { $avg: "$patientRating" },
                ratingCount: { $sum: 1 },
              },
            },
          ],
          as: "ratings",
        },
      },
      {
        $addFields: {
          averageRating: { $ifNull: [{ $first: "$ratings.averageRating" }, null] },
          ratingCount: { $ifNull: [{ $first: "$ratings.ratingCount" }, 0] },
          hasRatings: { $gt: [{ $ifNull: [{ $first: "$ratings.ratingCount" }, 0] }, 0] },
        },
      },
      {
        $facet: {
          data: [
            { $sort: doctorSort[query.sort] },
            { $skip: (query.page - 1) * query.limit },
            { $limit: query.limit },
            {
              $lookup: {
                from: DepartmentModel.collection.name,
                localField: "department",
                foreignField: "_id",
                as: "department",
              },
            },
            { $unwind: { path: "$department", preserveNullAndEmptyArrays: true } },
            {
              $project: {
                firstName: 1,
                lastName: 1,
                specialization: 1,
                professionalTitle: 1,
                qualifications: 1,
                department: { name: "$department.name", slug: "$department.slug" },
                licenseNumber: 1,
                yearsOfExperience: 1,
                consultationFee: 1,
                consultationModes: 1,
                clinicAffiliation: 1,
                languages: 1,
                bio: 1,
                location: 1,
                avatarUrl: 1,
                phone: 1,
                registrationStatus: 1,
                verificationStatus: 1,
                isActive: 1,
                averageRating: {
                  $cond: [
                    { $eq: ["$averageRating", null] },
                    null,
                    { $round: ["$averageRating", 1] },
                  ],
                },
                ratingCount: 1,
              },
            },
          ],
          metadata: [{ $count: "total" }],
        },
      },
    ]);
    const doctors = result?.data ?? [];
    const total = result?.metadata[0]?.total ?? 0;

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

export const getFeaturedDoctors: RequestHandler = async (_req, res, next) => {
  try {
    const data = await DoctorModel.aggregate([
      { $match: { isActive: true, ...APPROVED_DOCTOR_FILTER } },
      {
        $lookup: {
          from: AppointmentModel.collection.name,
          let: { doctorId: "$_id" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$doctor", "$$doctorId"] },
                    { $eq: ["$status", "completed"] },
                    { $isNumber: "$patientRating" },
                  ],
                },
              },
            },
            {
              $group: {
                _id: null,
                averageRating: { $avg: "$patientRating" },
                ratingCount: { $sum: 1 },
              },
            },
          ],
          as: "ratings",
        },
      },
      {
        $addFields: {
          averageRating: { $ifNull: [{ $first: "$ratings.averageRating" }, 0] },
          ratingCount: { $ifNull: [{ $first: "$ratings.ratingCount" }, 0] },
        },
      },
      { $sort: { ratingCount: -1, averageRating: -1, createdAt: -1 } },
      { $limit: 3 },
      {
        $lookup: {
          from: DepartmentModel.collection.name,
          localField: "department",
          foreignField: "_id",
          as: "department",
        },
      },
      { $unwind: { path: "$department", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          firstName: 1,
          lastName: 1,
          specialization: 1,
          professionalTitle: 1,
          qualifications: 1,
          department: { name: "$department.name", slug: "$department.slug" },
          licenseNumber: 1,
          yearsOfExperience: 1,
          consultationFee: 1,
          consultationModes: 1,
          clinicAffiliation: 1,
          languages: 1,
          bio: 1,
          location: 1,
          avatarUrl: 1,
          phone: 1,
          registrationStatus: 1,
          verificationStatus: 1,
          isActive: 1,
          averageRating: { $round: ["$averageRating", 1] },
          ratingCount: 1,
        },
      },
    ]);

    res.status(200).json({ success: true, data });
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
      ...APPROVED_DOCTOR_FILTER,
    })
      .select(`${publicDoctorFields} registrationStatus verificationStatus isActive`)
      .populate("department", "name slug")
      .lean();

    if (!doctor) {
      next(new AppError(404, "Doctor not found"));
      return;
    }

    const [rating] = await AppointmentModel.aggregate<{
      averageRating: number;
      ratingCount: number;
    }>([
      {
        $match: {
          doctor: new Types.ObjectId(doctorId),
          status: "completed",
          patientRating: { $type: "number" },
        },
      },
      {
        $group: {
          _id: null,
          averageRating: { $avg: "$patientRating" },
          ratingCount: { $sum: 1 },
        },
      },
      { $project: { _id: 0, averageRating: { $round: ["$averageRating", 1] }, ratingCount: 1 } },
    ]);

    res.status(200).json({
      success: true,
      data: {
        ...doctor,
        averageRating: rating?.averageRating ?? null,
        ratingCount: rating?.ratingCount ?? 0,
      },
    });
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

    const profile = await ensureOwnDoctorProfile(
      userId,
      req.authSession?.user.email,
      req.authSession?.user.name,
    );
    await profile.populate(
      "department",
      "name slug",
    );

    res.status(200).json({ success: true, data: profile });
  } catch (error) {
    next(error);
  }
};

export const ensureOwnDoctorProfileController: RequestHandler = async (req, res, next) => {
  try {
    const userId = req.authSession?.user.id;
    if (!userId) {
      next(new AppError(401, "Authentication required"));
      return;
    }
    const profile = await ensureOwnDoctorProfile(
      userId,
      req.authSession?.user.email,
      req.authSession?.user.name,
    );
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

  if (fields.consultationModes) {
    const conflictingSlot = await SlotModel.exists({
      doctor: doctor._id,
      status: "available",
      startsAt: { $gt: new Date() },
      mode: { $nin: fields.consultationModes },
    });
    if (conflictingSlot) {
      throw new AppError(
        409,
        "Remove future slots in the consultation mode before removing it from your profile",
      );
    }
  }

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
      ...APPROVED_DOCTOR_FILTER,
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
    const {
      departmentId,
      bio,
      location,
      clinicAffiliation,
      languages,
      ...doctorFields
    } = registration;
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
      ...(clinicAffiliation === undefined ? {} : { clinicAffiliation }),
      ...(languages === undefined ? {} : { languages }),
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
      isDemo: { $ne: true },
    })
      .select("+documents")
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
    if (await DoctorModel.exists({ _id: doctorId, isDemo: true })) {
      next(new AppError(409, "Fictional demo profiles cannot be verified"));
      return;
    }
    const hasLicenseDocument = await DoctorModel.exists({
      _id: doctorId,
      registrationStatus: "pending",
      "documents.kind": "license",
      isDemo: { $ne: true },
    });
    if (!hasLicenseDocument) {
      next(new AppError(409, "A license document must be uploaded before approval"));
      return;
    }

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
