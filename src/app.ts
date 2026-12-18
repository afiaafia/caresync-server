import express from "express";
import cors from "cors";
import helmet from "helmet";

import { env } from "./config/env.js";
import { getAuthHandler } from "./lib/auth.js";
import { errorHandler, notFoundHandler } from "./lib/errors.js";
import appointmentRoutes from "./modules/appointments/appointment.routes.js";
import departmentRoutes from "./modules/departments/department.routes.js";
import doctorRoutes from "./modules/doctors/doctor.routes.js";
import healthRoutes from "./modules/health/health.routes.js";
import slotRoutes from "./modules/slots/slot.routes.js";
import userRoutes from "./modules/users/user.routes.js";

const app = express();

app.use(helmet());

app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  })
);

// Better Auth must run before express.json().
app.all("/api/auth/*splat", (req, res, next) => {
  try {
    void getAuthHandler()(req, res).catch(next);
  } catch (error) {
    next(error);
  }
});

app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: true, limit: "10kb", parameterLimit: 100 }));

app.use("/api/health", healthRoutes);
app.use("/api/users", userRoutes);
app.use("/api/departments", departmentRoutes);
app.use("/api/doctors", doctorRoutes);
app.use("/api/slots", slotRoutes);
app.use("/api/appointments", appointmentRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
