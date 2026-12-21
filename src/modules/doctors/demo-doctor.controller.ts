import type { RequestHandler } from "express";
import { Types } from "mongoose";

import DepartmentModel from "../departments/models/department.model.js";
import { AppError } from "../../lib/errors.js";
import DoctorModel from "./models/doctor.model.js";
import type { DoctorListQuery } from "./doctor.validation.js";

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const demoDoctorFields =
  "firstName lastName specialization professionalTitle qualifications department yearsOfExperience consultationFee consultationModes clinicAffiliation languages bio location avatarUrl phone isDemo registrationStatus verificationStatus isActive";

const demoDoctorSort = {
  name_asc: { lastName: 1, firstName: 1 },
  fee_asc: { consultationFee: 1, lastName: 1 },
  fee_desc: { consultationFee: -1, lastName: 1 },
  experience_desc: { yearsOfExperience: -1, lastName: 1 },
  rating_desc: { lastName: 1, firstName: 1 },
  rating_asc: { lastName: 1, firstName: 1 },
  newest: { createdAt: -1 },
} as const;

const getDemoDoctorFilter = async (
  query: DoctorListQuery,
): Promise<Record<string, unknown> | null> => {
  const filter: Record<string, unknown> = {
    isDemo: true,
    demoDataKey: { $exists: true },
  };
  const conditions: Record<string, unknown>[] = [];

  if (query.q) {
    const search = new RegExp(escapeRegex(query.q), "i");
    conditions.push({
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
        isDemo: true,
      }).select("_id");
      if (!department) return null;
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
  if (conditions.length) filter.$and = conditions;
  return filter;
};

const findDemoDoctors = async (query: DoctorListQuery) => {
  const filter = await getDemoDoctorFilter(query);
  if (!filter) return { doctors: [], total: 0 };

  const [doctors, total] = await Promise.all([
    DoctorModel.find(filter)
      .select(demoDoctorFields)
      .populate("department", "name slug isDemo")
      .sort(demoDoctorSort[query.sort])
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean(),
    DoctorModel.countDocuments(filter),
  ]);
  return {
    doctors: doctors.map((doctor) => ({
      ...doctor,
      isDemo: true,
      registrationStatus: "pending" as const,
      verificationStatus: "pending" as const,
      isActive: false,
      averageRating: null,
      ratingCount: 0,
    })),
    total,
  };
};

export const listDemoDoctors: RequestHandler = async (_req, res, next) => {
  try {
    const query = res.locals.validated as DoctorListQuery;
    const { doctors, total } = await findDemoDoctors(query);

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

export const getFeaturedDemoDoctors: RequestHandler = async (_req, res, next) => {
  try {
    const { doctors } = await findDemoDoctors({
      page: 1,
      limit: 3,
      sort: "name_asc",
    });
    res.status(200).json({ success: true, data: doctors });
  } catch (error) {
    next(error);
  }
};

export const getDemoDoctor: RequestHandler = async (_req, res, next) => {
  try {
    const { doctorId } = res.locals.validated as { doctorId: string };
    const doctor = await DoctorModel.findOne({
      _id: doctorId,
      isDemo: true,
      demoDataKey: { $exists: true },
    })
      .select(demoDoctorFields)
      .populate("department", "name slug isDemo")
      .lean();

    if (!doctor) {
      next(new AppError(404, "Demo doctor profile not found"));
      return;
    }

    res.status(200).json({
      success: true,
      data: {
        ...doctor,
        isDemo: true,
        registrationStatus: "pending",
        verificationStatus: "pending",
        isActive: false,
        averageRating: null,
        ratingCount: 0,
      },
    });
  } catch (error) {
    next(error);
  }
};
