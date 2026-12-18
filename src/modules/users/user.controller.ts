import type { RequestHandler } from "express";
import {
  ObjectId,
  type Document,
  type Filter,
} from "mongodb";

import { authMongoClient } from "../../lib/auth.js";
import { AppError } from "../../lib/errors.js";
import type { UpdateUserProfileInput } from "./user.validation.js";

interface AuthUserRecord extends Document {
  _id?: ObjectId | string;
  id?: string;
}

const userCollection =
  authMongoClient.db("caresync").collection<AuthUserRecord>("user");

const userFilter = (email: string): Filter<AuthUserRecord> => ({ email });

const profileProjection = {
  id: 1,
  name: 1,
  email: 1,
  image: 1,
  phone: 1,
  dateOfBirth: 1,
  gender: 1,
  address: 1,
  role: 1,
  createdAt: 1,
  updatedAt: 1,
};

const readProfile = async (userId: string, email: string) => {
  const user = await userCollection.findOne(userFilter(email), {
    projection: profileProjection,
  });

  if (!user) return null;

  return {
    id: userId,
    name: user.name,
    email: user.email,
    image: user.image ?? null,
    phone: user.phone ?? null,
    dateOfBirth: user.dateOfBirth ?? null,
    gender: user.gender ?? null,
    address: user.address ?? null,
    role: user.role,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
};

export const getOwnUserProfile: RequestHandler = async (req, res, next) => {
  try {
    const userId = req.authSession?.user.id;
    const email = req.authSession?.user.email;
    if (!userId || !email) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    const profile = await readProfile(userId, email);
    if (!profile) {
      next(new AppError(404, "User profile not found"));
      return;
    }

    res.status(200).json({ success: true, data: profile });
  } catch (error) {
    next(error);
  }
};

export const updateOwnUserProfile: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const userId = req.authSession?.user.id;
    const email = req.authSession?.user.email;
    if (!userId || !email) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    const input = res.locals.validated as UpdateUserProfileInput;
    const fields = Object.fromEntries(
      Object.entries(input).filter(([, value]) => value !== undefined),
    );
    const result = await userCollection.updateOne(userFilter(email), {
      $set: { ...fields, updatedAt: new Date() },
    });

    if (result.matchedCount !== 1) {
      next(new AppError(404, "User profile not found"));
      return;
    }

    const profile = await readProfile(userId, email);
    if (!profile) {
      next(new AppError(404, "User profile not found"));
      return;
    }

    res.status(200).json({
      success: true,
      message: "User profile updated",
      data: profile,
    });
  } catch (error) {
    next(error);
  }
};
