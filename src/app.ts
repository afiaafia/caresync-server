import express from "express";
import cors from "cors";
import helmet from "helmet";
import { UUID } from "mongodb";

import { env } from "./config/env.js";
import { authMongoClient, getAuthHandler } from "./lib/auth.js";
import { errorHandler, notFoundHandler } from "./lib/errors.js";
import appointmentRoutes from "./modules/appointments/appointment.routes.js";
import adminRoutes from "./modules/admin/admin.routes.js";
import aiRoutes from "./modules/ai/assistant.routes.js";
import analyticsRoutes from "./modules/analytics/analytics.routes.js";
import departmentRoutes from "./modules/departments/department.routes.js";
import doctorRoutes from "./modules/doctors/doctor.routes.js";
import healthRoutes from "./modules/health/health.routes.js";
import medicalRecordRoutes from "./modules/medical-records/medical-record.routes.js";
import paymentRoutes from "./modules/payments/payment.routes.js";
import slotRoutes from "./modules/slots/slot.routes.js";
import supportRoutes from "./modules/support/support.routes.js";
import userRoutes from "./modules/users/user.routes.js";

const app = express();

app.use(helmet());

const allowedOrigins = new Set([
  env.CLIENT_URL,
  "https://caresync-client.vercel.app",
]);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error("Origin is not allowed by CORS"));
    },
    credentials: true,
    exposedHeaders: ["set-auth-token"],
  })
);

app.get("/api/auth/get-session", async (req, res, next) => {
  try {
    const authorization = req.headers.authorization;
    const bearer = authorization?.toLowerCase().startsWith("bearer ")
      ? authorization.slice(7).trim()
      : "";
    const rawCookie = (req.headers.cookie ?? "")
      .split(";")
      .map((part) => part.trim())
      .find((part) =>
        part.startsWith("__Secure-better-auth.session_token=") ||
        part.startsWith("better-auth.session_token="),
      );
    const cookieToken = rawCookie
      ? decodeURIComponent(rawCookie.slice(rawCookie.indexOf("=") + 1))
      : "";
    const candidates = [
      ...new Set([
        bearer,
        bearer.split(".")[0],
        cookieToken,
        cookieToken.split(".")[0],
      ]),
    ].filter(Boolean);
    const db = authMongoClient.db("caresync");
    const session = await db.collection("session").findOne({
      token: { $in: candidates },
    });
    res.setHeader("x-session-found", session ? "true" : "false");
    if (!session || (session.expiresAt instanceof Date && session.expiresAt <= new Date())) {
      res.status(200).json(null);
      return;
    }
    const userId = String(session.userId);
    const user = await db.collection("user").findOne(({
      $or: [
        { id: userId },
        { _id: userId },
        ...(UUID.isValid(userId) ? [{ _id: new UUID(userId) }] : []),
      ],
    } as never));
    res.setHeader("x-user-found", user ? "true" : "false");
    if (!user) {
      res.status(200).json(null);
      return;
    }
    res.status(200).json({
      session: {
        id: String(session.id ?? session._id),
        token: String(session.token),
        userId,
        expiresAt: session.expiresAt,
        createdAt: session.createdAt,
        updatedAt: session.updatedAt,
      },
      user: {
        id: userId,
        name: String(user.name ?? ""),
        email: String(user.email ?? ""),
        emailVerified: Boolean(user.emailVerified),
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        image: typeof user.image === "string" ? user.image : null,
        role: user.role,
      },
    });
  } catch (error) {
    next(error);
  }
});

// Better Auth must run before express.json().
app.all("/api/auth/*splat", (req, res, next) => {
  try {
    void getAuthHandler()(req, res).catch(next);
  } catch (error) {
    next(error);
  }
});

app.get("/", (req, res) => {
  const client = process.env.CLIENT_URL || "https://caresync-client.vercel.app";
  const qs = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
  res.redirect(`${client}/login${qs}`);
});
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: true, limit: "10kb", parameterLimit: 100 }));

app.use("/api/health", healthRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/users", userRoutes);
app.use("/api/departments", departmentRoutes);
app.use("/api/doctors", doctorRoutes);
app.use("/api/slots", slotRoutes);
app.use("/api/appointments", appointmentRoutes);
app.use("/api/medical-records", medicalRecordRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/support", supportRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
