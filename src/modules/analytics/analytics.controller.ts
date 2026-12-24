import type { RequestHandler } from "express";
import { Types } from "mongoose";

import { authMongoClient } from "../../lib/auth.js";
import { AppError } from "../../lib/errors.js";
import DoctorModel, {
  APPROVED_DOCTOR_FILTER,
} from "../doctors/models/doctor.model.js";
import PaymentTransactionModel from "../payments/payment.model.js";
import AppointmentModel from "../appointments/models/appointment.model.js";

const monthRange = () => {
  const now = new Date();
  return {
    start: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
    end: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)),
  };
};

const doctorForOperator = async (userId: string, email?: string | null) =>
  DoctorModel.findOne({
    ...(email ? { $or: [{ userId }, { email }] } : { userId }),
    isActive: true,
    ...APPROVED_DOCTOR_FILTER,
  })
    .select("_id")
    .lean();

const doctorAggregation = async (doctorId?: Types.ObjectId) => {
  const { start, end } = monthRange();
  return AppointmentModel.aggregate([
    ...(doctorId ? [{ $match: { doctor: doctorId } }] : []),
    {
      $lookup: {
        from: PaymentTransactionModel.collection.name,
        localField: "_id",
        foreignField: "appointmentId",
        as: "payment",
      },
    },
    {
      $addFields: {
        paidAmount: {
          $sum: {
            $map: {
              input: {
                $filter: {
                  input: "$payment",
                  as: "transaction",
                  cond: { $eq: ["$$transaction.status", "paid"] },
                },
              },
              as: "transaction",
              in: "$$transaction.amount",
            },
          },
        },
      },
    },
    {
      $group: {
        _id: "$doctor",
        totalAppointments: { $sum: 1 },
        monthlyAppointmentVolume: {
          $sum: {
            $cond: [
              { $and: [{ $gte: ["$startsAt", start] }, { $lt: ["$startsAt", end] }] },
              1,
              0,
            ],
          },
        },
        totalRevenue: { $sum: "$paidAmount" },
        averagePatientRating: { $avg: "$patientRating" },
        ratedAppointments: {
          $sum: { $cond: [{ $isNumber: "$patientRating" }, 1, 0] },
        },
        completedAppointments: {
          $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] },
        },
      },
    },
    {
      $lookup: {
        from: DoctorModel.collection.name,
        localField: "_id",
        foreignField: "_id",
        as: "doctor",
      },
    },
    { $unwind: { path: "$doctor", preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 0,
        doctorId: "$_id",
        doctorName: {
          $concat: [
            { $ifNull: ["$doctor.firstName", ""] },
            " ",
            { $ifNull: ["$doctor.lastName", ""] },
          ],
        },
        totalAppointments: 1,
        monthlyAppointmentVolume: 1,
        totalRevenue: 1,
        averagePatientRating: { $round: [{ $ifNull: ["$averagePatientRating", 0] }, 2] },
        ratedAppointments: 1,
        completedAppointments: 1,
      },
    },
    { $sort: { totalRevenue: -1 } },
  ]);
};

export const getOperatorAnalytics: RequestHandler = async (req, res, next) => {
  try {
    const userId = req.authSession?.user.id;
    if (!userId) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    const doctor = await doctorForOperator(userId, req.authSession?.user.email);
    if (!doctor) {
      next(new AppError(403, "An approved doctor profile is required"));
      return;
    }

    const [stats] = await doctorAggregation(doctor._id);
    const monthlyStats = await AppointmentModel.aggregate([
      { $match: { doctor: doctor._id } },
      {
        $lookup: {
          from: PaymentTransactionModel.collection.name,
          localField: "_id",
          foreignField: "appointmentId",
          as: "payment",
        },
      },
      {
        $addFields: {
          paidAmount: {
            $sum: {
              $map: {
                input: {
                  $filter: {
                    input: "$payment",
                    as: "transaction",
                    cond: { $eq: ["$$transaction.status", "paid"] },
                  },
                },
                as: "transaction",
                in: "$$transaction.amount",
              },
            },
          },
        },
      },
      {
        $group: {
          _id: { year: { $year: "$startsAt" }, month: { $month: "$startsAt" } },
          appointments: { $sum: 1 },
          revenue: { $sum: "$paidAmount" },
        },
      },
      {
        $project: {
          _id: 0,
          month: {
            $dateToString: {
              format: "%Y-%m",
              date: {
                $dateFromParts: { year: "$_id.year", month: "$_id.month", day: 1 },
              },
            },
          },
          appointments: 1,
          revenue: 1,
        },
      },
      { $sort: { month: 1 } },
    ]);
    res.status(200).json({
      success: true,
      data: stats
        ? { ...stats, monthlyStats }
        : {
            totalAppointments: 0,
            monthlyAppointmentVolume: 0,
            totalRevenue: 0,
            averagePatientRating: 0,
            ratedAppointments: 0,
            completedAppointments: 0,
            monthlyStats,
          },
    });
  } catch (error) {
    next(error);
  }
};

export const getAdminAnalytics: RequestHandler = async (_req, res, next) => {
  try {
    const { start, end } = monthRange();
    const [doctorStats, transactions, userRoles, topSpecialties] = await Promise.all([
      doctorAggregation(),
      PaymentTransactionModel.aggregate([
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
            amount: { $sum: "$amount" },
          },
        },
        { $project: { _id: 0, status: "$_id", count: 1, amount: 1 } },
      ]),
      authMongoClient
        .db("caresync")
        .collection("user")
        .aggregate([
          { $group: { _id: "$role", count: { $sum: 1 } } },
          { $project: { _id: 0, role: { $ifNull: ["$_id", "user"] }, count: 1 } },
        ])
        .toArray(),
      AppointmentModel.aggregate([
        { $match: { status: { $in: ["booked", "in_progress", "completed"] } } },
        {
          $lookup: {
            from: DoctorModel.collection.name,
            localField: "doctor",
            foreignField: "_id",
            as: "doctor",
          },
        },
        { $unwind: "$doctor" },
        {
          $group: {
            _id: "$doctor.specialization",
            appointmentCount: { $sum: 1 },
          },
        },
        { $project: { _id: 0, specialty: "$_id", appointmentCount: 1 } },
        { $sort: { appointmentCount: -1, specialty: 1 } },
        { $limit: 6 },
      ]),
    ]);

    const [monthlyAppointments] = await AppointmentModel.aggregate([
      {
        $match: {
          startsAt: { $gte: start, $lt: end },
        },
      },
      { $group: { _id: null, count: { $sum: 1 } } },
      { $project: { _id: 0, count: 1 } },
    ]);

    res.status(200).json({
      success: true,
      data: {
        monthlyAppointmentVolume: monthlyAppointments?.count ?? 0,
        doctors: doctorStats,
        transactions,
        usersByRole: userRoles,
        topSpecialties,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getPublicSummary: RequestHandler = async (_req, res, next) => {
  try {
    const [summary] = await AppointmentModel.aggregate([
      { $match: { status: "completed" } },
      {
        $group: {
          _id: null,
          completedAppointments: { $sum: 1 },
          averagePatientRating: { $avg: "$patientRating" },
          ratedAppointments: {
            $sum: { $cond: [{ $isNumber: "$patientRating" }, 1, 0] },
          },
        },
      },
      {
        $project: {
          _id: 0,
          completedAppointments: 1,
          averagePatientRating: {
            $cond: [
              { $gt: ["$ratedAppointments", 0] },
              { $round: ["$averagePatientRating", 1] },
              null,
            ],
          },
          ratedAppointments: 1,
        },
      },
    ]);

    const testimonials = await AppointmentModel.aggregate([
      {
        $match: {
          status: "completed",
          publishReview: true,
          patientRating: { $gte: 1 },
          patientReview: { $type: "string", $ne: "" },
        },
      },
      { $sort: { updatedAt: -1 } },
      { $limit: 6 },
      {
        $lookup: {
          from: DoctorModel.collection.name,
          localField: "doctor",
          foreignField: "_id",
          as: "doctor",
        },
      },
      { $unwind: { path: "$doctor", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          review: "$patientReview",
          rating: "$patientRating",
          specialist: {
            $concat: [
              { $ifNull: ["$doctor.firstName", "CareSync specialist"] },
              " ",
              { $ifNull: ["$doctor.lastName", ""] },
            ],
          },
        },
      },
    ]);

    res.status(200).json({
      success: true,
      data: {
        completedAppointments: summary?.completedAppointments ?? 0,
        averagePatientRating: summary?.averagePatientRating ?? null,
        ratedAppointments: summary?.ratedAppointments ?? 0,
        testimonials,
      },
    });
  } catch (error) {
    next(error);
  }
};
