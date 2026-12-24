import { fromNodeHeaders } from "better-auth/node";
import type { RequestHandler } from "express";
import { ObjectId } from "mongodb";

import { authMongoClient, getAuth } from "../../lib/auth.js";
import { AppError } from "../../lib/errors.js";
import DoctorModel, {
  APPROVED_DOCTOR_FILTER,
} from "../doctors/models/doctor.model.js";
import type { AdminUsersQuery } from "./admin.validation.js";

const userCollection = authMongoClient.db("caresync").collection("user");

export const listUsers: RequestHandler = async (req, res, next) => {
  try {
    const query = res.locals.validated as AdminUsersQuery;
    const headers = fromNodeHeaders(req.headers);
    const result = await getAuth().api.listUsers({
      headers,
      query: {
        limit: query.limit,
        offset: (query.page - 1) * query.limit,
        ...(query.search
          ? {
              searchValue: query.search,
              searchField: "email",
              searchOperator: "contains",
            }
          : {}),
      },
    });

    const doctors = await DoctorModel.find({}).select("userId email imageUrl").lean();
    const docImgByUser = new Map<string, string>();
    for (const d of doctors) {
      const dImg = (d as Record<string, unknown>).imageUrl as string | undefined;
      if (dImg) {
        if (d.userId) docImgByUser.set(String(d.userId), dImg);
        if (d.email) docImgByUser.set(String(d.email).toLowerCase(), dImg);
      }
    }
    const enrichedUsers = result.users.map((u) => ({
      ...u,
      image: u.image || docImgByUser.get(String(u.id)) || docImgByUser.get(String(u.email ?? "").toLowerCase()) || null,
    }));

    res.status(200).json({
      success: true,
      data: enrichedUsers,
      pagination: {
        page: query.page,
        limit: query.limit,
        total: result.total,
        pages: Math.ceil(result.total / query.limit),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const updateUserRole: RequestHandler = async (req, res, next) => {
  try {
    const actingUserId = req.authSession?.user.id;
    const { userId } = res.locals.validatedParams as { userId: string };
    const { role } = res.locals.validated as { role: "user" | "operator" | "admin" };
    if (!actingUserId) {
      next(new AppError(401, "Authentication required"));
      return;
    }
    if (actingUserId === userId) {
      next(new AppError(409, "Administrators cannot change their own role"));
      return;
    }

    if (role === "operator") {
      const doctor = await DoctorModel.exists({
        userId,
        isActive: true,
        ...APPROVED_DOCTOR_FILTER,
      });
      if (!doctor) {
        next(new AppError(409, "Operator role requires an approved doctor profile"));
        return;
      }
    }

    const userCount = await userCollection.countDocuments({
      $or: [
        { id: userId },
        ...(ObjectId.isValid(userId) ? [{ _id: new ObjectId(userId) }] : []),
      ],
    });
    if (!userCount) {
      next(new AppError(404, "User not found"));
      return;
    }

    const user = await userCollection.findOne(
      {
        $or: [
          { id: userId },
          ...(ObjectId.isValid(userId) ? [{ _id: new ObjectId(userId) }] : []),
        ],
      },
      { projection: { role: 1, isDemo: 1 } },
    );
    if (user?.isDemo === true) {
      next(new AppError(409, "Demo accounts cannot be assigned a platform role"));
      return;
    }
    if (user?.role === "admin" && role !== "admin") {
      const adminCount = await userCollection.countDocuments({ role: "admin" });
      if (adminCount <= 1) {
        next(new AppError(409, "The last administrator cannot be demoted"));
        return;
      }
    }

    const result = await getAuth().api.setRole({
      headers: fromNodeHeaders(req.headers),
      body: { userId, role },
    });
    res.status(200).json({
      success: true,
      message: "User role updated",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const updateUserSuspension: RequestHandler = async (req, res, next) => {
  try {
    const actingUserId = req.authSession?.user.id;
    const { userId } = res.locals.validatedParams as { userId: string };
    const { suspended, reason } = res.locals.validatedBody as {
      suspended: boolean;
      reason?: string;
    };
    if (!actingUserId) {
      next(new AppError(401, "Authentication required"));
      return;
    }
    if (actingUserId === userId) {
      next(new AppError(409, "Administrators cannot suspend their own account"));
      return;
    }

    const user = await userCollection.findOne({
      $or: [
        { id: userId },
        ...(ObjectId.isValid(userId) ? [{ _id: new ObjectId(userId) }] : []),
      ],
    });
    if (!user) {
      next(new AppError(404, "User not found"));
      return;
    }
    if (user.isDemo === true) {
      next(new AppError(409, "Demo accounts cannot be suspended or reactivated"));
      return;
    }
    if (Boolean(user.banned) === suspended) {
      res.status(200).json({
        success: true,
        message: suspended ? "Account is already suspended" : "Account is already active",
        data: { id: userId, suspended },
      });
      return;
    }

    if (suspended && user.role === "admin") {
      const activeAdmins = await userCollection.countDocuments({
        role: "admin",
        banned: { $ne: true },
      });
      if (activeAdmins <= 1) {
        next(new AppError(409, "The last active administrator cannot be suspended"));
        return;
      }
    }

    const doctor = await DoctorModel.findOne({
      $or: [
        { userId },
        ...(typeof user.email === "string" ? [{ email: user.email }] : []),
      ],
    }).select("_id isActive suspendedByAdmin");
    const deactivatedDoctor = Boolean(suspended && doctor?.isActive);
    if (deactivatedDoctor && doctor) {
      doctor.isActive = false;
      doctor.suspendedByAdmin = true;
      await doctor.save();
    }

    const headers = fromNodeHeaders(req.headers);
    if (suspended) {
      try {
        await getAuth().api.banUser({
          headers,
          body: {
            userId,
            banReason: reason || "Suspended by a CareSync administrator",
          },
        });
      } catch (error) {
        if (deactivatedDoctor && doctor) {
          try {
            doctor.isActive = true;
            doctor.suspendedByAdmin = false;
            await doctor.save();
          } catch (rollbackError) {
            throw new AggregateError(
              [error, rollbackError],
              "Account suspension failed and the doctor profile could not be restored",
            );
          }
        }
        throw error;
      }
    } else {
      await getAuth().api.unbanUser({ headers, body: { userId } });
      if (doctor?.suspendedByAdmin) {
        doctor.isActive = true;
        doctor.suspendedByAdmin = false;
        await doctor.save();
      }
    }

    res.status(200).json({
      success: true,
      message: suspended ? "Account suspended" : "Account reactivated",
      data: { id: userId, suspended },
    });
  } catch (error) {
    next(error);
  }
};
