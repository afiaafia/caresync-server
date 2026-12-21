import "dotenv/config";

import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { Server } from "node:http";
import { test } from "node:test";

const makeCookieHeader = (setCookies: string[]): string =>
  setCookies.map((value) => value.split(";", 1)[0]).join("; ");

const configuredMongoUri = process.env.MONGODB_URI;
const testMongoUri = process.env.TEST_MONGODB_URI;
const canRunMongoIntegration = (() => {
  if (!testMongoUri || !configuredMongoUri) return false;
  try {
    return new URL(testMongoUri).host !== new URL(configuredMongoUri).host;
  } catch {
    return false;
  }
})();
const mongoTestSkip = canRunMongoIntegration
  ? false
  : "Set TEST_MONGODB_URI to a separate isolated MongoDB endpoint to run live auth tests";

const runAuthIntegration = async (): Promise<void> => {
  if (!testMongoUri || !canRunMongoIntegration) return;
  process.env.MONGODB_URI = testMongoUri;

  const [
    { default: app },
    authModule,
    mongoose,
    { default: DepartmentModel },
    { default: DoctorModel },
    { connectDatabase },
    { env },
  ] = await Promise.all([
    import("../src/app.js"),
    import("../src/lib/auth.js"),
    import("mongoose"),
    import("../src/modules/departments/models/department.model.js"),
    import("../src/modules/doctors/models/doctor.model.js"),
    import("../src/config/database.js"),
    import("../src/config/env.js"),
  ]);

  const database = authModule.authMongoClient.db("caresync");
  const users = database.collection("user");
  const testId = randomUUID();
  const patientEmail = `phase1-patient-${testId}@example.com`;
  const adminEmail = `phase1-admin-${testId}@example.com`;
  const patientPassword = `CareSync-${randomBytes(12).toString("base64url")}`;
  const adminPassword = `CareSync-${randomBytes(12).toString("base64url")}`;
  const testEmails: string[] = [];
  let patientUserId: string | undefined;
  let departmentId: unknown;
  let server: Server | undefined;

  const ensureEmailIsUnused = async (email: string): Promise<void> => {
    assert.equal(
      await users.countDocuments({ email }, { limit: 1 }),
      0,
      "generated test email already exists",
    );
    testEmails.push(email);
  };

  const sendAuthRequest = (
    url: string,
    origin: string,
    init: RequestInit = {},
  ): Promise<Response> => {
    const headers = new Headers(init.headers);
    headers.set("origin", origin);
    return fetch(url, { ...init, headers });
  };

  try {
    await connectDatabase();

    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const baseUrl = `http://127.0.0.1:${address.port}`;

    if (env.BETTER_AUTH_GOOGLE_ID && env.BETTER_AUTH_GOOGLE_SECRET) {
      const googleSignIn = await sendAuthRequest(
        `${baseUrl}/api/auth/sign-in/social`,
        env.CLIENT_URL,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            provider: "google",
            callbackURL: `${env.CLIENT_URL}/dashboard`,
          }),
        },
      );
      assert.equal(googleSignIn.status, 200, "Google OAuth initiation failed");
      const googleBody = await googleSignIn.json();
      assert.equal(new URL(googleBody.url).origin, "https://accounts.google.com");
      assert.equal(googleBody.redirect, true);
    }

    const invalidPasswords = ["Aa123", "lowercase-only", "UPPERCASE-ONLY"];
    for (const password of invalidPasswords) {
      const email = `phase1-invalid-${randomUUID()}@example.com`;
      await ensureEmailIsUnused(email);

      const response = await sendAuthRequest(
        `${baseUrl}/api/auth/sign-up/email`,
        env.CLIENT_URL,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: "Invalid Password", email, password }),
        },
      );

      assert.equal(response.status, 400, "invalid password was accepted");
      assert.equal(
        await users.countDocuments({ email }, { limit: 1 }),
        0,
        "invalid password created an account",
      );
    }

    for (const role of ["admin", "operator"]) {
      const email = `phase1-role-${role}-${randomUUID()}@example.com`;
      await ensureEmailIsUnused(email);

      const response = await sendAuthRequest(
        `${baseUrl}/api/auth/sign-up/email`,
        env.CLIENT_URL,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name: "Role Protection Check",
            email,
            password: patientPassword,
            role,
          }),
        },
      );

      assert.equal(
        response.status,
        400,
        `public sign-up accepted the ${role} role`,
      );
      assert.equal(
        await users.countDocuments({ email }, { limit: 1 }),
        0,
        "rejected role assignment created an account",
      );
    }

    const unauthenticatedDoctorRegistration = await sendAuthRequest(
      `${baseUrl}/api/doctors/registrations`,
      env.CLIENT_URL,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      },
    );
    assert.equal(unauthenticatedDoctorRegistration.status, 401);

    const unauthenticatedRoleChange = await sendAuthRequest(
      `${baseUrl}/api/auth/admin/set-role`,
      env.CLIENT_URL,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId: "unknown", role: "admin" }),
      },
    );
    assert.equal(unauthenticatedRoleChange.status, 401);

    await ensureEmailIsUnused(patientEmail);
    const signUpResponse = await sendAuthRequest(
      `${baseUrl}/api/auth/sign-up/email`,
      env.CLIENT_URL,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "Phase 1 Test Patient",
          email: patientEmail,
          password: patientPassword,
        }),
      },
    );
    assert.equal(signUpResponse.status, 200, "Patient sign-up failed");
    const signUpBody = await signUpResponse.json();
    patientUserId = signUpBody.user?.id;
    assert.ok(patientUserId, "sign-up did not return a user id");
    assert.equal(signUpBody.user.role, "user");

    const storedPatient = await users.findOne(
      { email: patientEmail },
      { projection: { role: 1 } },
    );
    assert.equal(storedPatient?.role, "user");

    const signUpCookies = signUpResponse.headers.getSetCookie();
    assert.ok(
      signUpCookies.some((value) => /session_token/i.test(value)),
      "sign-up did not issue a session cookie",
    );
    const signUpCookieHeader = makeCookieHeader(signUpCookies);
    const signUpLogout = await sendAuthRequest(
      `${baseUrl}/api/auth/sign-out`,
      env.CLIENT_URL,
      {
        method: "POST",
        headers: { cookie: signUpCookieHeader },
      },
    );
    assert.equal(signUpLogout.status, 200);

    const signInResponse = await sendAuthRequest(
      `${baseUrl}/api/auth/sign-in/email`,
      env.CLIENT_URL,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: patientEmail, password: patientPassword }),
      },
    );
    assert.equal(signInResponse.status, 200, "Patient login failed");
    const signInBody = await signInResponse.json();
    assert.ok(signInBody.user?.id === patientUserId);
    assert.ok(signInBody.user.email === patientEmail);
    assert.equal(signInBody.user.role, "user");

    const sessionCookies = signInResponse.headers.getSetCookie();
    const sessionCookie = sessionCookies.find((value) =>
      /session_token/i.test(value),
    );
    assert.ok(sessionCookie, "login did not issue a session cookie");
    assert.ok(
      /;\s*httponly(?:;|$)/i.test(sessionCookie),
      "session cookie is not HttpOnly",
    );
    assert.ok(
      /;\s*samesite=lax(?:;|$)/i.test(sessionCookie),
      "session cookie SameSite policy is incorrect",
    );
    assert.equal(
      /;\s*secure(?:;|$)/i.test(sessionCookie),
      env.NODE_ENV === "production",
      "session cookie Secure flag does not match the environment",
    );

    const patientCookieHeader = makeCookieHeader(sessionCookies);
    const sessionResponse = await sendAuthRequest(
      `${baseUrl}/api/auth/get-session`,
      env.CLIENT_URL,
      { headers: { cookie: patientCookieHeader } },
    );
    assert.equal(sessionResponse.status, 200);
    const sessionBody = await sessionResponse.json();
    assert.ok(
      sessionBody?.user?.id === patientUserId &&
        sessionBody.user.email === patientEmail &&
        sessionBody.user.role === "user",
      "session did not return the signed-in Patient account",
    );

    const userRoleChange = await sendAuthRequest(
      `${baseUrl}/api/auth/admin/set-role`,
      env.CLIENT_URL,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: patientCookieHeader,
        },
        body: JSON.stringify({ userId: patientUserId, role: "admin" }),
      },
    );
    assert.equal(userRoleChange.status, 403);

    const department = await DepartmentModel.create({
      name: `Phase 1 ${testId}`,
      slug: `phase1-${testId}`,
    });
    departmentId = department._id;

    const doctorRegistration = await sendAuthRequest(
      `${baseUrl}/api/doctors/registrations`,
      env.CLIENT_URL,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: patientCookieHeader,
        },
        body: JSON.stringify({
          firstName: "Phase",
          lastName: "Doctor",
          phone: "+1-555-0199",
          licenseNumber: `PHASE1-${testId}`,
          specialization: "Cardiology",
          departmentId: department.id,
          yearsOfExperience: 5,
          consultationFee: 80,
        }),
      },
    );
    assert.equal(doctorRegistration.status, 201);
    const doctorRegistrationBody = await doctorRegistration.json();
    const doctorId = doctorRegistrationBody.data?.id;
    assert.ok(doctorId, "Doctor registration did not return an id");

    const pendingDoctor = await DoctorModel.findById(doctorId).lean();
    assert.equal(pendingDoctor?.registrationStatus, "pending");
    assert.equal(pendingDoctor?.verificationStatus, "pending");
    assert.equal(pendingDoctor?.isActive, false);
    assert.equal(pendingDoctor?.userId, patientUserId);

    const userApprovalAttempt = await sendAuthRequest(
      `${baseUrl}/api/doctors/registrations/${doctorId}/approve`,
      env.CLIENT_URL,
      {
        method: "POST",
        headers: { cookie: patientCookieHeader },
      },
    );
    assert.equal(userApprovalAttempt.status, 403);

    await ensureEmailIsUnused(adminEmail);
    const createAdminResponse = await authModule.getAuth().api.createUser({
      body: {
        name: "Phase 1 Test Administrator",
        email: adminEmail,
        password: adminPassword,
        role: "admin",
      },
    });
    const adminUserId = createAdminResponse.user.id;

    const adminSignIn = await sendAuthRequest(
      `${baseUrl}/api/auth/sign-in/email`,
      env.CLIENT_URL,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: adminEmail, password: adminPassword }),
      },
    );
    assert.equal(adminSignIn.status, 200, "test Admin login failed");
    const adminCookieHeader = makeCookieHeader(
      adminSignIn.headers.getSetCookie(),
    );

    const pendingList = await sendAuthRequest(
      `${baseUrl}/api/doctors/registrations/pending`,
      env.CLIENT_URL,
      { headers: { cookie: adminCookieHeader } },
    );
    assert.equal(pendingList.status, 200);
    const pendingListBody = await pendingList.json();
    assert.ok(
      pendingListBody.data.some((item: { id?: string; _id?: string }) =>
        [item.id, item._id].includes(doctorId),
      ),
      "Admin pending list did not include the application",
    );

    const approvalResponse = await sendAuthRequest(
      `${baseUrl}/api/doctors/registrations/${doctorId}/approve`,
      env.CLIENT_URL,
      {
        method: "POST",
        headers: { cookie: adminCookieHeader },
      },
    );
    assert.equal(approvalResponse.status, 200, "Admin approval failed");

    const approvedDoctor = await DoctorModel.findById(doctorId).lean();
    assert.equal(approvedDoctor?.registrationStatus, "approved");
    assert.equal(approvedDoctor?.isActive, true);

    const operatorSessionResponse = await sendAuthRequest(
      `${baseUrl}/api/auth/get-session`,
      env.CLIENT_URL,
      { headers: { cookie: patientCookieHeader } },
    );
    const operatorSession = await operatorSessionResponse.json();
    assert.ok(
      operatorSession?.user?.id === patientUserId &&
        operatorSession.user.role === "operator",
      "approved Doctor account did not receive the Operator role",
    );

    const operatorRegistrationAttempt = await sendAuthRequest(
      `${baseUrl}/api/doctors/registrations`,
      env.CLIENT_URL,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: patientCookieHeader,
        },
        body: JSON.stringify({}),
      },
    );
    assert.equal(operatorRegistrationAttempt.status, 403);

    const signOutResponse = await sendAuthRequest(
      `${baseUrl}/api/auth/sign-out`,
      env.CLIENT_URL,
      {
        method: "POST",
        headers: { cookie: patientCookieHeader },
      },
    );
    assert.equal(signOutResponse.status, 200);

    const afterSignOut = await sendAuthRequest(
      `${baseUrl}/api/auth/get-session`,
      env.CLIENT_URL,
      { headers: { cookie: patientCookieHeader } },
    );
    assert.equal(afterSignOut.status, 200);
    assert.ok((await afterSignOut.json()) === null);

    const adminLogout = await sendAuthRequest(
      `${baseUrl}/api/auth/sign-out`,
      env.CLIENT_URL,
      {
        method: "POST",
        headers: { cookie: adminCookieHeader },
      },
    );
    assert.equal(adminLogout.status, 200);

    assert.ok(adminUserId);
  } finally {
    const activeServer = server;
    if (activeServer) {
      await new Promise<void>((resolve, reject) => {
        activeServer.close((error) => (error ? reject(error) : resolve()));
        activeServer.closeAllConnections();
      });
    }

    if (patientUserId) {
      await DoctorModel.deleteMany({ userId: patientUserId });
    }
    if (departmentId) {
      await DepartmentModel.deleteOne({ _id: departmentId });
    }

    for (const email of testEmails) {
      const persistedUser = await users.findOne(
        { email },
        { projection: { id: 1 } },
      );
      const userId =
        typeof persistedUser?.id === "string" ? persistedUser.id : undefined;

      if (userId) {
        await database.collection("session").deleteMany({ userId });
        await database.collection("account").deleteMany({ userId });
      }

      await database
        .collection("verification")
        .deleteMany({ identifier: email });
      await users.deleteOne({ email });
    }

    await Promise.all([mongoose.disconnect(), authModule.authMongoClient.close()]);
  }
};

test(
  "Patient and Doctor auth flows enforce password and role policies",
  { skip: mongoTestSkip },
  runAuthIntegration,
);
