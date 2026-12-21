import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { RequestHandler } from "express";

import { env } from "../../config/env.js";
import { authMongoClient } from "../../lib/auth.js";
import { identifyUpload, MAX_UPLOAD_BYTES } from "../../lib/file-validation.js";
import { AppError } from "../../lib/errors.js";
import { uploadImageToImgBB } from "../../lib/imgbb.js";
import DoctorModel from "./models/doctor.model.js";
import type { DoctorDocumentKind } from "./document.validation.js";

const userCollection = authMongoClient.db("caresync").collection("user");
const documentDirectory = path.resolve(env.UPLOAD_STORAGE_PATH);
const documentMimeTypes = [
  "image/jpeg",
  "image/png",
  "application/pdf",
] as const;
const avatarMimeTypes = ["image/jpeg", "image/png", "image/webp"] as const;

const readUpload = (req: Parameters<RequestHandler>[0]): Buffer => {
  if (!Buffer.isBuffer(req.body)) {
    throw new AppError(400, "Upload must use application/octet-stream");
  }
  if (req.body.length > MAX_UPLOAD_BYTES) {
    throw new AppError(413, "File must not exceed 5 MB");
  }
  return req.body;
};

export const uploadDoctorDocument: RequestHandler = async (
  req,
  res,
  next,
) => {
  let storedPath: string | undefined;
  try {
    const userId = req.authSession?.user.id;
    const email = req.authSession?.user.email;
    if (!userId || !email) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    const { kind } = res.locals.validatedQuery as { kind: DoctorDocumentKind };
    const file = readUpload(req);
    const accepted = identifyUpload(file, documentMimeTypes);
    const doctor = await DoctorModel.findOne({
      $or: [{ userId }, { email }],
      registrationStatus: { $in: ["pending", "approved"] },
    }).select("+documents");
    if (!doctor) {
      next(new AppError(404, "Submit a doctor application before uploading documents"));
      return;
    }

    const storageKey = `${randomUUID()}.${accepted.extension}`;
    storedPath = path.join(documentDirectory, storageKey);
    await mkdir(documentDirectory, { recursive: true, mode: 0o700 });
    await writeFile(storedPath, file, { flag: "wx", mode: 0o600 });
    doctor.documents.push({
      kind,
      storageKey,
      originalName: typeof req.get("x-file-name") === "string"
        ? req.get("x-file-name")!.replace(/[^\w .()-]/g, "_").slice(0, 180)
        : `verification-document.${accepted.extension}`,
      contentType: accepted.contentType,
      uploadedAt: new Date(),
    });
    await doctor.save();
    storedPath = undefined;

    res.status(201).json({
      success: true,
      message: "Verification document uploaded",
      data: { id: doctor.documents.at(-1)?._id, kind },
    });
  } catch (error) {
    if (storedPath) await rm(storedPath, { force: true });
    next(error);
  }
};

export const getDoctorDocument: RequestHandler = async (req, res, next) => {
  try {
    const session = req.authSession;
    const { doctorId, documentId } = res.locals.validatedParams as {
      doctorId: string;
      documentId: string;
    };
    if (!session) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    const doctor = await DoctorModel.findById(doctorId).select("+documents");
    if (!doctor) {
      next(new AppError(404, "Doctor document not found"));
      return;
    }
    const isOwner =
      doctor.userId === session.user.id ||
      doctor.email.toLowerCase() === session.user.email.toLowerCase();
    if (!isOwner && session.user.role !== "admin") {
      next(new AppError(403, "Insufficient permissions"));
      return;
    }

    const document = doctor.documents.find(
      (item) => item._id.toString() === documentId,
    );
    if (!document || !/^[a-f\d-]{36}\.(jpg|png|pdf)$/.test(document.storageKey)) {
      next(new AppError(404, "Doctor document not found"));
      return;
    }

    let file: Buffer;
    try {
      file = await readFile(path.join(documentDirectory, document.storageKey));
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") {
        next(new AppError(404, "Stored document is unavailable"));
        return;
      }
      throw error;
    }
    res.setHeader("Content-Type", document.contentType);
    res.setHeader("Content-Disposition", "inline");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.status(200).send(file);
  } catch (error) {
    next(error);
  }
};

export const uploadOwnAvatar: RequestHandler = async (req, res, next) => {
  try {
    const session = req.authSession;
    if (!session) {
      next(new AppError(401, "Authentication required"));
      return;
    }
    const file = readUpload(req);
    const accepted = identifyUpload(file, avatarMimeTypes);
    const imageUrl = await uploadImageToImgBB(
      file,
      `caresync-avatar.${accepted.extension}`,
      accepted.contentType,
    );

    const updated = await userCollection.updateOne(
      { email: session.user.email },
      { $set: { image: imageUrl, updatedAt: new Date() } },
    );
    if (updated.matchedCount !== 1) {
      next(new AppError(404, "User profile not found"));
      return;
    }
    await DoctorModel.updateOne(
      { $or: [{ userId: session.user.id }, { email: session.user.email }] },
      { $set: { avatarUrl: imageUrl } },
    );
    res.status(200).json({
      success: true,
      message: "Profile image updated",
      data: { image: imageUrl },
    });
  } catch (error) {
    next(error);
  }
};
