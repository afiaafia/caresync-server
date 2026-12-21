import type { RequestHandler } from "express";
import { ObjectId, type Filter } from "mongodb";
import { Types } from "mongoose";

import { authMongoClient } from "../../lib/auth.js";
import { AppError } from "../../lib/errors.js";
import AppointmentModel from "../appointments/models/appointment.model.js";
import DoctorModel, {
  APPROVED_DOCTOR_FILTER,
} from "../doctors/models/doctor.model.js";
import MedicalRecordModel from "./medical-record.model.js";
import type { ConsultationInput } from "./medical-record.validation.js";

const ownDoctor = (userId: string, email?: string | null) =>
  DoctorModel.findOne({
    ...(email ? { $or: [{ userId }, { email }] } : { userId }),
    isActive: true,
    ...APPROVED_DOCTOR_FILTER,
  }).select("_id");

const userCollection = authMongoClient.db("caresync").collection("user");

export const getPatientHistory: RequestHandler = async (req, res, next) => {
  try {
    const session = req.authSession;
    if (!session) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    const requestedPatientId =
      typeof req.query.patientId === "string" ? req.query.patientId : undefined;
    let patientId = session.user.id;
    let operatorDoctorId: Types.ObjectId | undefined;

    if (session.user.role === "operator") {
      const doctor = await ownDoctor(session.user.id, session.user.email);
      if (!doctor) {
        next(new AppError(403, "An approved doctor profile is required"));
        return;
      }
      if (!requestedPatientId) {
        next(new AppError(400, "patientId is required for operator history access"));
        return;
      }
      const hasAppointment = await AppointmentModel.exists({
        patientId: requestedPatientId,
        doctor: doctor._id,
      });
      if (!hasAppointment) {
        next(new AppError(403, "Patient history is available only for your patients"));
        return;
      }
      patientId = requestedPatientId;
      operatorDoctorId = doctor._id;
    } else if (session.user.role === "admin") {
      if (!requestedPatientId) {
        next(new AppError(400, "patientId is required for admin history access"));
        return;
      }
      patientId = requestedPatientId;
    } else if (session.user.role !== "user") {
      next(new AppError(403, "Insufficient permissions"));
      return;
    }

    const appointmentFilter = {
      patientId,
      ...(operatorDoctorId ? { doctor: operatorDoctorId } : {}),
    };
    const recordFilter = {
      patientId,
      ...(operatorDoctorId ? { doctorId: operatorDoctorId } : {}),
    };
    const [appointments, records, patient] = await Promise.all([
      AppointmentModel.find(appointmentFilter)
        .populate("doctor", "firstName lastName specialization")
        .sort({ startsAt: -1 })
        .limit(100)
        .lean(),
      MedicalRecordModel.find(recordFilter)
        .populate("doctorId", "firstName lastName specialization")
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
      session.user.role === "operator" || session.user.role === "admin"
        ? userCollection.findOne(
            {
              $or: [
                { id: patientId },
                ...(ObjectId.isValid(patientId)
                  ? [{ _id: new ObjectId(patientId) }]
                  : []),
              ],
            } as Filter<Record<string, unknown>>,
            {
              projection: {
                name: 1,
                email: 1,
                image: 1,
                phone: 1,
                dateOfBirth: 1,
                gender: 1,
              },
            },
          )
        : Promise.resolve(null),
    ]);

    res.status(200).json({
      success: true,
      data: {
        appointments,
        records,
        ...(patient
          ? {
              patient: {
                name: patient.name,
                email: patient.email,
                image: patient.image ?? null,
                phone: patient.phone ?? null,
                dateOfBirth: patient.dateOfBirth ?? null,
                gender: patient.gender ?? null,
              },
            }
          : {}),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const upsertConsultation: RequestHandler = async (req, res, next) => {
  try {
    const session = req.authSession;
    const { appointmentId } = res.locals.validatedParams as {
      appointmentId: string;
    };
    if (!session) {
      next(new AppError(401, "Authentication required"));
      return;
    }
    const doctor = await ownDoctor(session.user.id, session.user.email);
    if (!doctor) {
      next(new AppError(403, "An approved doctor profile is required"));
      return;
    }

    const appointment = await AppointmentModel.findOne({
      _id: appointmentId,
      doctor: doctor._id,
    }).select("patientId status");
    if (!appointment) {
      next(new AppError(404, "Appointment not found"));
      return;
    }
    if (appointment.status !== "completed") {
      next(new AppError(409, "Consultation notes can be saved after the appointment is completed"));
      return;
    }

    const input = res.locals.validated as ConsultationInput;
    const record = await MedicalRecordModel.findOneAndUpdate(
      { appointmentId: appointment._id },
      {
        $set: {
          patientId: appointment.patientId,
          doctorId: doctor._id,
          ...input,
          updatedBy: session.user.id,
        },
      },
      { upsert: true, returnDocument: "after", runValidators: true },
    );

    res.status(200).json({
      success: true,
      message: "Consultation record saved",
      data: record,
    });
  } catch (error) {
    next(error);
  }
};
