import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import express from "express";
import { parseInputData } from "better-auth/db";
import mongoose, { Types } from "mongoose";
import { z } from "zod";

import DepartmentModel from "../src/modules/departments/models/department.model.js";
import DoctorModel from "../src/modules/doctors/models/doctor.model.js";
import { AUTH_ROLES, authRolePlugin, isAuthRole } from "../src/lib/auth-roles.js";
import { authSessionOptions } from "../src/lib/auth-security.js";
import { errorHandler, notFoundHandler } from "../src/lib/errors.js";
import { satisfiesPasswordPolicy } from "../src/lib/password-policy.js";
import { validate } from "../src/middlewares/validate.js";

process.env.NODE_ENV = "test";
process.env.PORT = "5000";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/caresync-test";
process.env.BETTER_AUTH_SECRET = "caresync-phase1-test-secret-not-production";
process.env.BETTER_AUTH_URL = "http://localhost:5000";

const appPromise = import("../src/app.js");
const envPromise = import("../src/config/env.js");

const withServer = async <T>(
  app: express.Express,
  run: (baseUrl: string) => Promise<T>,
): Promise<T> => {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");

  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Test server did not bind to a TCP port");
  }

  try {
    return await run(`http://127.0.0.1:${address.port}`);
  } finally {
    const closed = new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    server.closeAllConnections();
    await closed;
  }
};

test("Department and Doctor schemas validate required and constrained fields", async () => {
  const department = new DepartmentModel({
    name: " Cardiology ",
    slug: "Cardiology",
  });

  assert.equal(department.name, "Cardiology");
  assert.equal(department.slug, "cardiology");
  assert.equal(department.imageUrl, "");
  assert.equal(await department.validate(), undefined);

  const invalidDepartment = new DepartmentModel({
    name: "x",
    slug: "not a slug",
  });
  const departmentError = await invalidDepartment.validate().catch(
    (error: unknown) => error,
  );
  assert.ok(departmentError instanceof mongoose.Error.ValidationError);
  assert.ok(departmentError?.errors.name);
  assert.ok(departmentError?.errors.slug);

  const doctor = new DoctorModel({
    firstName: "Ada",
    lastName: "Lovelace",
    email: "ADA@example.com",
    phone: "+1-555-0100",
    licenseNumber: "LIC-100",
    specialization: "Cardiology",
    department: new Types.ObjectId(),
    consultationFee: 80,
  });

  assert.equal(doctor.email, "ada@example.com");
  assert.equal(doctor.registrationStatus, "pending");
  assert.equal(doctor.verificationStatus, "pending");
  assert.equal(doctor.isActive, false);
  assert.deepEqual(doctor.consultationModes, ["in_person"]);
  assert.equal(await doctor.validate(), undefined);

  const invalidDoctor = new DoctorModel({
    firstName: "Grace",
    lastName: "Hopper",
    email: "grace@example.com",
    phone: "+1-555-0101",
    licenseNumber: "LIC-101",
    specialization: "Neurology",
    department: new Types.ObjectId(),
    consultationFee: -1,
  });
  const doctorError = await invalidDoctor.validate().catch(
    (error: unknown) => error,
  );
  assert.ok(doctorError instanceof mongoose.Error.ValidationError);
  assert.ok(doctorError?.errors.consultationFee);
});

test("health endpoint retains security headers, CORS, and its response", async () => {
  const { default: app } = await appPromise;

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/health`, {
      headers: { origin: "http://localhost:3000" },
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(
      response.headers.get("access-control-allow-origin"),
      "http://localhost:3000",
    );
    assert.equal(body.success, true);
    assert.equal(body.data.status, "ok");
  });
});

test("unknown API routes return the standard 404 response", async () => {
  const { default: app } = await appPromise;

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/unknown`);
    const body = await response.json();

    assert.equal(response.status, 404);
    assert.deepEqual(body, {
      success: false,
      message: "API endpoint not found",
    });
  });
});

test("Better Auth rejects role assignment in public sign-up input", async () => {
  const roleFields = authRolePlugin.schema.user.fields;

  for (const role of ["admin", "operator"]) {
    assert.throws(
      () =>
        parseInputData(
          { role },
          { fields: roleFields, action: "create" },
        ),
      /role is not allowed to be set/i,
      `public sign-up must reject ${role}`,
    );
  }

  assert.equal(authRolePlugin.options?.defaultRole, "user");
  assert.equal(roleFields.role.input, false);
});

test("password policy requires six characters and mixed letter case", () => {
  assert.equal(satisfiesPasswordPolicy("CareSync"), true);
  assert.equal(satisfiesPasswordPolicy("Aa123"), false);
  assert.equal(satisfiesPasswordPolicy("lowercase"), false);
  assert.equal(satisfiesPasswordPolicy("UPPERCASE"), false);
});

test("Better Auth roles, session policy, and environment constraints are configured", async () => {
  const { envSchema } = await envPromise;

  assert.equal(authRolePlugin.options?.defaultRole, "user");
  assert.deepEqual(authRolePlugin.options?.adminRoles, ["admin"]);
  assert.deepEqual(
    Object.keys(authRolePlugin.options?.roles ?? {}).sort(),
    ["admin", "operator", "user"],
  );
  assert.deepEqual(AUTH_ROLES, ["user", "operator", "admin"]);
  assert.deepEqual(authSessionOptions(true), {
    session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
    advanced: {
      database: { generateId: "uuid" },
      useSecureCookies: true,
      defaultCookieAttributes: {
        httpOnly: true,
        secure: true,
        sameSite: "lax",
      },
    },
  });
  assert.equal(isAuthRole("operator"), true);
  assert.equal(isAuthRole("owner"), false);
  assert.equal(
    envSchema.safeParse({ ...process.env, PORT: "65536" }).success,
    false,
  );
  assert.equal(
    envSchema.safeParse({ ...process.env, MONGODB_URI: "mongodb://" }).success,
    false,
  );
  assert.equal(
    envSchema.safeParse({
      ...process.env,
      BETTER_AUTH_GOOGLE_ID: "",
      BETTER_AUTH_GOOGLE_SECRET: "",
    }).success,
    true,
  );
  assert.equal(
    envSchema.safeParse({
      ...process.env,
      BETTER_AUTH_GOOGLE_ID: "test-google-client",
      BETTER_AUTH_GOOGLE_SECRET: "",
    }).success,
    false,
  );
  assert.equal(
    envSchema.safeParse({
      ...process.env,
      BETTER_AUTH_GOOGLE_ID: "",
      BETTER_AUTH_GOOGLE_SECRET: "test-google-secret",
    }).success,
    false,
  );
  assert.equal(
    envSchema.safeParse({
      ...process.env,
      BETTER_AUTH_GOOGLE_ID: "test-google-client",
      BETTER_AUTH_GOOGLE_SECRET: "test-google-secret",
    }).success,
    true,
  );
  assert.equal(
    envSchema.safeParse({
      ...process.env,
      NODE_ENV: "production",
      CLIENT_URL: "http://localhost:3000",
      BETTER_AUTH_URL: "http://localhost:5000",
    }).success,
    false,
  );
});

test("Zod validation and centralized errors produce consistent responses", async () => {
  const app = express();
  app.use(express.json());
  app.post(
    "/echo",
    validate(z.object({ name: z.string().min(2) })),
    (_req, res) => res.status(200).json(res.locals.validated),
  );
  app.use(notFoundHandler);
  app.use(errorHandler);

  await withServer(app, async (baseUrl) => {
    const invalidResponse = await fetch(`${baseUrl}/echo`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "" }),
    });
    const invalidBody = await invalidResponse.json();

    assert.equal(invalidResponse.status, 400);
    assert.equal(invalidBody.success, false);
    assert.equal(invalidBody.message, "Request validation failed");
    assert.equal(invalidBody.errors[0].path, "name");

    const validResponse = await fetch(`${baseUrl}/echo`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "CareSync" }),
    });
    assert.equal(validResponse.status, 200);
    assert.deepEqual(await validResponse.json(), { name: "CareSync" });
  });
});
