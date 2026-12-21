import type { RequestHandler } from "express";
import { Types } from "mongoose";

import DoctorModel from "../doctors/models/doctor.model.js";
import { AppError } from "../../lib/errors.js";
import { identifyUpload } from "../../lib/file-validation.js";
import { uploadImageToImgBB } from "../../lib/imgbb.js";
import DepartmentModel from "./models/department.model.js";
import type {
  CreateDepartmentInput,
  UpdateDepartmentInput,
} from "./department.validation.js";

const resolveDepartment = (departmentId: string) =>
  Types.ObjectId.isValid(departmentId)
    ? DepartmentModel.findById(departmentId)
    : DepartmentModel.findOne({ slug: departmentId.toLowerCase() });

export const listDepartments: RequestHandler = async (_req, res, next) => {
  try {
    const { page, limit } = res.locals.validated as {
      page: number;
      limit: number;
    };
    const filter = { isActive: true };
    const [departments, total] = await Promise.all([
      DepartmentModel.find(filter)
        .sort({ name: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      DepartmentModel.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: departments,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    next(error);
  }
};

export const listAllDepartments: RequestHandler = async (_req, res, next) => {
  try {
    const { page, limit } = res.locals.validated as {
      page: number;
      limit: number;
    };
    const [departments, total] = await Promise.all([
      DepartmentModel.find()
        .sort({ name: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      DepartmentModel.countDocuments(),
    ]);

    res.status(200).json({
      success: true,
      data: departments,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    next(error);
  }
};

export const getDepartment: RequestHandler = async (req, res, next) => {
  try {
    const { departmentId } = res.locals.validatedParams as {
      departmentId: string;
    };
    const department = await resolveDepartment(departmentId);

    if (!department || !department.isActive) {
      next(new AppError(404, "Department not found"));
      return;
    }

    res.status(200).json({ success: true, data: department });
  } catch (error) {
    next(error);
  }
};

export const createDepartment: RequestHandler = async (_req, res, next) => {
  try {
    const input = res.locals.validated as CreateDepartmentInput;
    const { description, ...fields } = input;
    const department = await DepartmentModel.create({
      ...fields,
      ...(description === undefined ? {} : { description }),
    });
    res.status(201).json({
      success: true,
      message: "Department created",
      data: department,
    });
  } catch (error) {
    next(error);
  }
};

export const updateDepartment: RequestHandler = async (req, res, next) => {
  try {
    const { departmentId } = res.locals.validatedParams as {
      departmentId: string;
    };
    const input = res.locals.validatedBody as UpdateDepartmentInput;
    const department = await resolveDepartment(departmentId);

    if (!department) {
      next(new AppError(404, "Department not found"));
      return;
    }

    Object.assign(department, input);
    await department.save();
    res.status(200).json({
      success: true,
      message: "Department updated",
      data: department,
    });
  } catch (error) {
    next(error);
  }
};

export const uploadDepartmentImage: RequestHandler = async (req, res, next) => {
  try {
    const { departmentId } = res.locals.validatedParams as {
      departmentId: string;
    };
    if (!Buffer.isBuffer(req.body)) {
      next(new AppError(400, "Upload must use application/octet-stream"));
      return;
    }

    const department = await resolveDepartment(departmentId);
    if (!department) {
      next(new AppError(404, "Department not found"));
      return;
    }
    const accepted = identifyUpload(req.body, [
      "image/jpeg",
      "image/png",
      "image/webp",
    ]);
    department.imageUrl = await uploadImageToImgBB(
      req.body,
      `caresync-${department.slug}.${accepted.extension}`,
      accepted.contentType,
    );
    await department.save();

    res.status(200).json({
      success: true,
      message: "Department image uploaded",
      data: department,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteDepartment: RequestHandler = async (req, res, next) => {
  try {
    const { departmentId } = res.locals.validatedParams as {
      departmentId: string;
    };
    const department = await resolveDepartment(departmentId);

    if (!department) {
      next(new AppError(404, "Department not found"));
      return;
    }

    const hasDoctors = await DoctorModel.exists({ department: department._id });
    if (hasDoctors) {
      next(new AppError(409, "Department is in use by Doctor profiles"));
      return;
    }

    await department.deleteOne();
    res.status(200).json({
      success: true,
      message: "Department deleted",
    });
  } catch (error) {
    next(error);
  }
};
