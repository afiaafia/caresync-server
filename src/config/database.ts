import mongoose from "mongoose";

import { env } from "./env.js";
import {
  connectAuthDatabase,
  authMongoClient,
  getAuth,
} from "../lib/auth.js";

export const connectDatabase = async (): Promise<void> => {
  try {
    await mongoose.connect(env.MONGODB_URI, {
      dbName: "caresync",
    });

    await connectAuthDatabase();
    getAuth();

    console.log("MongoDB connected successfully.");
    console.log(`Mongoose database: ${mongoose.connection.name}`);
    console.log(`Better Auth database: ${authMongoClient.db("caresync").databaseName}`);
  } catch (error) {
    console.error("MongoDB connection failed:", error);
    throw error;
  }
};
