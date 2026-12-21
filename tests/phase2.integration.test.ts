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
  : "Set TEST_MONGODB_URI to a separate isolated MongoDB endpoint to run live API tests";

const runPhase2Integration = async (): Promise<void> => {
  if (!testMongoUri || !canRunMongoIntegration) return;
  process.env.MONGODB_URI = testMongoUri;

  const [
    { default: app },
    authModule,
    mongoose,
    { Types },
    { connectDatabase },
    { env },
    { default: DepartmentModel },
    { default: DoctorModel },
    { default: SlotModel },
    { default: AppointmentModel },
  ] = await Promise.all([
    import("../src/app.js"),
    import("../src/lib/auth.js"),
    import("mongoose"),
    import("mongoose"),
    import("../src/config/database.js"),
    import("../src/config/env.js"),
    import("../src/modules/departments/models/department.model.js"),
    import("../src/modules/doctors/models/doctor.model.js"),
    import("../src/modules/slots/models/slot.model.js"),
    import("../src/modules/appointments/models/appointment.model.js"),
  ]);

  const database = authModule.authMongoClient.db("caresync");
  const users = database.collection("user");
  const testId = randomUUID();
  const emailByRole = {
    patient: `phase2-patient-${testId}@example.com`,
    otherPatient: `phase2-other-${testId}@example.com`,
    applicant: `phase2-applicant-${testId}@example.com`,
    rejectedApplicant: `phase2-rejected-${testId}@example.com`,
    operator: `phase2-operator-${testId}@example.com`,
    admin: `phase2-admin-${testId}@example.com`,
  };
  const password = `CareSync-${randomBytes(12).toString("base64url")}`;
  const registeredEmails: string[] = [];
  const userIds: string[] = [];
  const doctorIds: string[] = [];
  const departmentSlugs = [
    `phase-two-${testId}`,
    `phase-two-delete-${testId}`,
  ];
  const departmentIds: string[] = [];
  const slotIds: string[] = [];
  const appointmentIds: string[] = [];
  let server: Server | undefined;
  let databaseConnected = false;

  const request = (
    baseUrl: string,
    path: string,
    options: {
      method?: string;
      cookie?: string;
      body?: unknown;
    } = {},
  ): Promise<Response> => {
    const headers = new Headers({ origin: env.CLIENT_URL });
    if (options.body !== undefined) {
      headers.set("content-type", "application/json");
    }
    if (options.cookie) headers.set("cookie", options.cookie);
    return fetch(`${baseUrl}${path}`, {
      method: options.method ?? "GET",
      headers,
      ...(options.body === undefined
        ? {}
        : { body: JSON.stringify(options.body) }),
    });
  };

  const createUser = async (
    email: string,
    role?: "user" | "operator" | "admin",
  ): Promise<string> => {
    assert.equal(
      await users.countDocuments({ email }, { limit: 1 }),
      0,
      "generated account email already exists",
    );
    registeredEmails.push(email);
    const result = await authModule.getAuth().api.createUser({
      body: {
        name: "CareSync Phase 2 Test",
        email,
        password,
        ...(role ? { role } : {}),
      },
    });
    userIds.push(result.user.id);
    return result.user.id;
  };

  const signIn = async (baseUrl: string, email: string): Promise<string> => {
    const response = await request(baseUrl, "/api/auth/sign-in/email", {
      method: "POST",
      body: { email, password },
    });
    assert.equal(response.status, 200, "test account login failed");
    const cookie = makeCookieHeader(response.headers.getSetCookie());
    assert.ok(cookie.length > 0, "test account login did not issue a cookie");
    return cookie;
  };

  try {
    await connectDatabase();
    databaseConnected = true;

    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const [patientId, otherPatientId, applicantId, rejectedApplicantId, operatorId] =
      await Promise.all([
        createUser(emailByRole.patient),
        createUser(emailByRole.otherPatient),
        createUser(emailByRole.applicant),
        createUser(emailByRole.rejectedApplicant),
        createUser(emailByRole.operator, "operator"),
      ]);
    const adminId = await createUser(emailByRole.admin, "admin");
    const [
      patientCookie,
      otherPatientCookie,
      applicantCookie,
      rejectedApplicantCookie,
      operatorCookie,
      adminCookie,
    ] = await Promise.all([
      signIn(baseUrl, emailByRole.patient),
      signIn(baseUrl, emailByRole.otherPatient),
      signIn(baseUrl, emailByRole.applicant),
      signIn(baseUrl, emailByRole.rejectedApplicant),
      signIn(baseUrl, emailByRole.operator),
      signIn(baseUrl, emailByRole.admin),
    ]);

    const unauthenticatedProfile = await request(baseUrl, "/api/users/me");
    assert.equal(unauthenticatedProfile.status, 401);
    const invalidProfile = await request(baseUrl, "/api/users/me", {
      method: "PATCH",
      cookie: patientCookie,
      body: {},
    });
    assert.equal(invalidProfile.status, 400);
    const profileResponse = await request(baseUrl, "/api/users/me", {
      cookie: patientCookie,
    });
    assert.equal(profileResponse.status, 200);
    const profile = (await profileResponse.json()).data;
    assert.equal(profile.email, emailByRole.patient);
    assert.equal(profile.role, "user");
    const profileUpdate = await request(baseUrl, "/api/users/me", {
      method: "PATCH",
      cookie: patientCookie,
      body: {
        name: "Updated Test Patient",
        email: "not-the-account@example.com",
        role: "admin",
        phone: "+1-555-0110",
        dateOfBirth: "1990-02-10",
        gender: "prefer_not_to_say",
        address: "10 Test Street",
      },
    });
    assert.equal(profileUpdate.status, 200);
    const updatedProfile = (await profileUpdate.json()).data;
    assert.equal(updatedProfile.name, "Updated Test Patient");
    assert.equal(updatedProfile.phone, "+1-555-0110");
    assert.equal(updatedProfile.email, emailByRole.patient);
    assert.equal(updatedProfile.role, "user");
    assert.equal(updatedProfile.id, patientId);

    const unauthorizedDepartmentCreate = await request(
      baseUrl,
      "/api/departments",
      {
        method: "POST",
        cookie: patientCookie,
        body: { name: "Unauthorized", slug: "unauthorized" },
      },
    );
    assert.equal(unauthorizedDepartmentCreate.status, 403);
    const noSessionDepartmentCreate = await request(
      baseUrl,
      "/api/departments",
      {
        method: "POST",
        body: { name: "Unauthenticated", slug: "unauthenticated" },
      },
    );
    assert.equal(noSessionDepartmentCreate.status, 401);

    const departmentResponse = await request(baseUrl, "/api/departments", {
      method: "POST",
      cookie: adminCookie,
      body: {
        name: `Phase Two ${testId}`,
        slug: departmentSlugs[0],
        description: "Phase 2 integration test department",
      },
    });
    assert.equal(departmentResponse.status, 201);
    const departmentData = (await departmentResponse.json()).data;
    const departmentId = String(departmentData.id ?? departmentData._id);
    departmentIds.push(departmentId);

    const publicDepartments = await request(
      baseUrl,
      `/api/departments?page=1&limit=10`,
    );
    assert.equal(publicDepartments.status, 200);
    assert.ok(
      (await publicDepartments.json()).data.some(
        (department: { slug: string }) =>
          department.slug === departmentSlugs[0],
      ),
    );
    const departmentDetail = await request(
      baseUrl,
      `/api/departments/${departmentSlugs[0]}`,
    );
    assert.equal(departmentDetail.status, 200);
    const unauthenticatedDepartmentImage = await request(
      baseUrl,
      `/api/departments/${departmentSlugs[0]}/image`,
      { method: "POST" },
    );
    assert.equal(unauthenticatedDepartmentImage.status, 401);
    const forbiddenDepartmentImage = await request(
      baseUrl,
      `/api/departments/${departmentSlugs[0]}/image`,
      { method: "POST", cookie: patientCookie },
    );
    assert.equal(forbiddenDepartmentImage.status, 403);
    const departmentUpdate = await request(
      baseUrl,
      `/api/departments/${departmentId}`,
      {
        method: "PATCH",
        cookie: adminCookie,
        body: { description: "Updated Phase 2 department" },
      },
    );
    assert.equal(departmentUpdate.status, 200);
    assert.equal(
      (await departmentUpdate.json()).data.description,
      "Updated Phase 2 department",
    );
    const invalidDepartmentUpdate = await request(
      baseUrl,
      `/api/departments/${departmentId}`,
      { method: "PATCH", cookie: adminCookie, body: {} },
    );
    assert.equal(invalidDepartmentUpdate.status, 400);

    const unusedDepartmentResponse = await request(
      baseUrl,
      "/api/departments",
      {
        method: "POST",
        cookie: adminCookie,
        body: {
          name: `Delete Phase Two ${testId}`,
          slug: departmentSlugs[1],
        },
      },
    );
    assert.equal(unusedDepartmentResponse.status, 201);
    const unusedDepartmentData = (await unusedDepartmentResponse.json()).data;
    const unusedDepartmentId = String(
      unusedDepartmentData.id ?? unusedDepartmentData._id,
    );
    departmentIds.push(unusedDepartmentId);
    const departmentDelete = await request(
      baseUrl,
      `/api/departments/${unusedDepartmentId}`,
      { method: "DELETE", cookie: adminCookie },
    );
    assert.equal(departmentDelete.status, 200);

    const registrationPayload = {
      firstName: "Ada",
      lastName: "Care",
      phone: "+1-555-0190",
      specialization: "Cardiology",
      professionalTitle: "Consultant Cardiologist",
      qualifications: ["MD", "Board-certified in Cardiology"],
      departmentId,
      yearsOfExperience: 8,
      consultationFee: 85,
      consultationModes: ["online", "in_person"],
      clinicAffiliation: "CareSync Test Clinic",
      languages: ["English"],
      location: "Northside",
      licenseNumber: `PHASE2-${testId}-APPROVE`,
    };
    const registrationResponse = await request(
      baseUrl,
      "/api/doctors/registrations",
      {
        method: "POST",
        cookie: applicantCookie,
        body: registrationPayload,
      },
    );
    assert.equal(registrationResponse.status, 201);
    const doctorId = (await registrationResponse.json()).data.id as string;
    doctorIds.push(doctorId);
    const pendingDoctor = await DoctorModel.findById(doctorId).lean();
    assert.equal(pendingDoctor?.verificationStatus, "pending");
    assert.equal(pendingDoctor?.isActive, false);
    const pendingIsHidden = await request(
      baseUrl,
      `/api/doctors?q=Ada&department=${departmentSlugs[0]}`,
    );
    assert.equal(pendingIsHidden.status, 200);
    assert.equal((await pendingIsHidden.json()).pagination.total, 0);

    const rejectedRegistration = await request(
      baseUrl,
      "/api/doctors/registrations",
      {
        method: "POST",
        cookie: rejectedApplicantCookie,
        body: {
          ...registrationPayload,
          firstName: "Grace",
          licenseNumber: `PHASE2-${testId}-REJECT`,
        },
      },
    );
    assert.equal(rejectedRegistration.status, 201);
    const rejectedDoctorId = (await rejectedRegistration.json()).data
      .id as string;
    doctorIds.push(rejectedDoctorId);

    const approvalForbidden = await request(
      baseUrl,
      `/api/doctors/registrations/${doctorId}/approve`,
      { method: "POST", cookie: patientCookie },
    );
    assert.equal(approvalForbidden.status, 403);
    const approvalResponse = await request(
      baseUrl,
      `/api/doctors/registrations/${doctorId}/approve`,
      { method: "POST", cookie: adminCookie },
    );
    assert.equal(approvalResponse.status, 200);
    const approvedDoctor = await DoctorModel.findById(doctorId).lean();
    assert.equal(approvedDoctor?.verificationStatus, "verified");
    assert.equal(approvedDoctor?.isActive, true);

    const rejectionResponse = await request(
      baseUrl,
      `/api/doctors/registrations/${rejectedDoctorId}/reject`,
      { method: "POST", cookie: adminCookie },
    );
    assert.equal(rejectionResponse.status, 200);
    const rejectedDoctor = await DoctorModel.findById(rejectedDoctorId).lean();
    assert.equal(rejectedDoctor?.verificationStatus, "rejected");
    assert.equal(rejectedDoctor?.isActive, false);

    const rejectedOperatorSession = await request(
      baseUrl,
      "/api/auth/get-session",
      { cookie: rejectedApplicantCookie },
    );
    assert.equal((await rejectedOperatorSession.json()).user.role, "user");

    const operatorProfile = await request(baseUrl, "/api/doctors/me", {
      cookie: applicantCookie,
    });
    assert.equal(operatorProfile.status, 200);
    const profileUpdateResponse = await request(
      baseUrl,
      "/api/doctors/me",
      {
        method: "PATCH",
        cookie: applicantCookie,
        body: {
          consultationFee: 95,
          bio: `phase2 ${testId}`,
          professionalTitle: "Senior Cardiologist",
          qualifications: ["MD", "Fellowship in Cardiology"],
          consultationModes: ["online"],
          clinicAffiliation: "Updated CareSync Clinic",
          languages: ["English", "Bangla"],
          licenseNumber: "ATTEMPTED-CHANGE",
          verificationStatus: "pending",
        },
      },
    );
    assert.equal(profileUpdateResponse.status, 200);
    const updatedDoctorProfile = (await profileUpdateResponse.json()).data;
    assert.equal(updatedDoctorProfile.consultationFee, 95);
    assert.deepEqual(updatedDoctorProfile.qualifications, ["MD", "Fellowship in Cardiology"]);
    assert.equal(updatedDoctorProfile.consultationModes[0], "online");
    assert.equal(updatedDoctorProfile.verificationStatus, "verified");
    assert.equal(updatedDoctorProfile.licenseNumber, registrationPayload.licenseNumber);
    const patientDoctorProfile = await request(
      baseUrl,
      "/api/doctors/me",
      { cookie: patientCookie },
    );
    assert.equal(patientDoctorProfile.status, 403);

    const secondDoctor = await DoctorModel.create({
      firstName: "Other",
      lastName: "Operator",
      email: emailByRole.operator,
      phone: "+1-555-0188",
      licenseNumber: `PHASE2-${testId}-OTHER`,
      specialization: "Neurology",
      department: new Types.ObjectId(departmentId),
      userId: operatorId,
      registrationStatus: "approved",
      verificationStatus: "verified",
      yearsOfExperience: 4,
      consultationFee: 70,
      location: "Northside",
      bio: `phase2 ${testId}`,
      isActive: true,
    });
    doctorIds.push(secondDoctor.id);
    const adminDoctorUpdate = await request(
      baseUrl,
      `/api/doctors/${secondDoctor.id}`,
      {
        method: "PATCH",
        cookie: adminCookie,
        body: { consultationFee: 75 },
      },
    );
    assert.equal(adminDoctorUpdate.status, 200);
    const otherOperatorProfile = await request(
      baseUrl,
      `/api/doctors/${secondDoctor.id}`,
      { method: "PATCH", cookie: applicantCookie, body: { consultationFee: 1 } },
    );
    assert.equal(otherOperatorProfile.status, 403);

    const publicDoctors = await request(
      baseUrl,
      `/api/doctors?q=Ada&department=${departmentSlugs[0]}&minFee=90&maxFee=100&location=Northside&sort=fee_asc&page=1&limit=1`,
    );
    assert.equal(publicDoctors.status, 200);
    const doctorList = await publicDoctors.json();
    assert.equal(doctorList.data.length, 1);
    assert.equal(doctorList.pagination.total, 1);
    assert.equal(doctorList.data[0]._id, doctorId);
    assert.equal(doctorList.data[0].email, undefined);
    const firstDoctorPage = await request(
      baseUrl,
      `/api/doctors?q=${testId}&department=${departmentSlugs[0]}&minFee=60&maxFee=100&location=Northside&sort=fee_asc&page=1&limit=1`,
    );
    const secondDoctorPage = await request(
      baseUrl,
      `/api/doctors?q=${testId}&department=${departmentSlugs[0]}&minFee=60&maxFee=100&location=Northside&sort=fee_asc&page=2&limit=1`,
    );
    assert.equal(firstDoctorPage.status, 200);
    assert.equal(secondDoctorPage.status, 200);
    assert.equal(
      (await firstDoctorPage.json()).data[0]._id,
      secondDoctor.id,
    );
    assert.equal((await secondDoctorPage.json()).data[0]._id, doctorId);
    const doctorDetail = await request(
      baseUrl,
      `/api/doctors/${doctorId}`,
    );
    assert.equal(doctorDetail.status, 200);
    const rejectedDoctorDetail = await request(
      baseUrl,
      `/api/doctors/${rejectedDoctorId}`,
    );
    assert.equal(rejectedDoctorDetail.status, 404);
    const invalidDoctorQuery = await request(
      baseUrl,
      "/api/doctors?minFee=100&maxFee=20",
    );
    assert.equal(invalidDoctorQuery.status, 400);

    const unauthenticatedSlotCreate = await request(
      baseUrl,
      "/api/slots",
      {
        method: "POST",
        body: {
          startsAt: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
          endsAt: new Date(Date.now() + 49 * 60 * 60 * 1000).toISOString(),
        },
      },
    );
    assert.equal(unauthenticatedSlotCreate.status, 401);
    const patientSlotCreate = await request(baseUrl, "/api/slots", {
      method: "POST",
      cookie: patientCookie,
      body: {
        startsAt: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
        endsAt: new Date(Date.now() + 49 * 60 * 60 * 1000).toISOString(),
      },
    });
    assert.equal(patientSlotCreate.status, 403);

    const slotStart = new Date(Date.now() + 72 * 60 * 60 * 1000);
    const slotEnd = new Date(slotStart.getTime() + 30 * 60 * 1000);
    const invalidSlot = await request(baseUrl, "/api/slots", {
      method: "POST",
      cookie: applicantCookie,
      body: {
        startsAt: slotStart.toISOString(),
        endsAt: slotStart.toISOString(),
      },
    });
    assert.equal(invalidSlot.status, 400);
    const slotResponse = await request(baseUrl, "/api/slots", {
      method: "POST",
      cookie: applicantCookie,
      body: {
        startsAt: slotStart.toISOString(),
        endsAt: slotEnd.toISOString(),
      },
    });
    assert.equal(slotResponse.status, 201);
    const slotData = (await slotResponse.json()).data;
    const slotId = String(slotData.id ?? slotData._id);
    slotIds.push(slotId);
    const conflictingModesUpdate = await request(
      baseUrl,
      "/api/doctors/me",
      {
        method: "PATCH",
        cookie: applicantCookie,
        body: { consultationModes: ["in_person"] },
      },
    );
    assert.equal(conflictingModesUpdate.status, 409);

    const overlapResponse = await request(baseUrl, "/api/slots", {
      method: "POST",
      cookie: applicantCookie,
      body: {
        startsAt: new Date(slotStart.getTime() + 5 * 60 * 1000).toISOString(),
        endsAt: new Date(slotEnd.getTime() + 5 * 60 * 1000).toISOString(),
      },
    });
    assert.equal(overlapResponse.status, 409);

    const ownerUpdateResponse = await request(
      baseUrl,
      `/api/slots/${slotId}`,
      {
        method: "PATCH",
        cookie: applicantCookie,
        body: {
          endsAt: new Date(slotEnd.getTime() + 5 * 60 * 1000).toISOString(),
        },
      },
    );
    assert.equal(ownerUpdateResponse.status, 200);
    const foreignSlotUpdate = await request(
      baseUrl,
      `/api/slots/${slotId}`,
      {
        method: "PATCH",
        cookie: operatorCookie,
        body: { endsAt: new Date(slotEnd.getTime() + 10 * 60 * 1000).toISOString() },
      },
    );
    assert.equal(foreignSlotUpdate.status, 404);
    const ownSlots = await request(baseUrl, "/api/slots/mine", {
      cookie: applicantCookie,
    });
    assert.equal(ownSlots.status, 200);
    assert.ok(
      (await ownSlots.json()).data.some(
        (slot: { _id: string }) => slot._id === slotId,
      ),
    );
    const unauthenticatedAvailability = await request(
      baseUrl,
      `/api/slots/availability?doctorId=${doctorId}&limit=10`,
    );
    assert.equal(unauthenticatedAvailability.status, 401);
    const availability = await request(
      baseUrl,
      `/api/doctors/${doctorId}/slots?limit=10`,
    );
    assert.equal(availability.status, 200);
    assert.ok(
      (await availability.json()).data.some(
        (slot: { _id: string }) => slot._id === slotId,
      ),
    );
    const operatorAvailability = await request(
      baseUrl,
      `/api/slots/availability?doctorId=${doctorId}&limit=10`,
      { cookie: applicantCookie },
    );
    assert.equal(operatorAvailability.status, 200);
    const foreignOperatorAvailability = await request(
      baseUrl,
      `/api/slots/availability?doctorId=${secondDoctor.id}&limit=10`,
      { cookie: applicantCookie },
    );
    assert.equal(foreignOperatorAvailability.status, 403);

    const deleteSlotStart = new Date(Date.now() + 96 * 60 * 60 * 1000);
    const deleteSlotResponse = await request(baseUrl, "/api/slots", {
      method: "POST",
      cookie: applicantCookie,
      body: {
        startsAt: deleteSlotStart.toISOString(),
        endsAt: new Date(deleteSlotStart.getTime() + 30 * 60 * 1000).toISOString(),
      },
    });
    assert.equal(deleteSlotResponse.status, 201);
    const deleteSlot = (await deleteSlotResponse.json()).data;
    const deleteSlotId = String(deleteSlot.id ?? deleteSlot._id);
    slotIds.push(deleteSlotId);
    const foreignSlotDelete = await request(
      baseUrl,
      `/api/slots/${deleteSlotId}`,
      { method: "DELETE", cookie: operatorCookie },
    );
    assert.equal(foreignSlotDelete.status, 404);
    const ownSlotDelete = await request(
      baseUrl,
      `/api/slots/${deleteSlotId}`,
      { method: "DELETE", cookie: applicantCookie },
    );
    assert.equal(ownSlotDelete.status, 200);

    const noSessionBooking = await request(baseUrl, "/api/appointments", {
      method: "POST",
      body: { slotId },
    });
    assert.equal(noSessionBooking.status, 401);
    const invalidBooking = await request(baseUrl, "/api/appointments", {
      method: "POST",
      cookie: patientCookie,
      body: { slotId: "invalid" },
    });
    assert.equal(invalidBooking.status, 400);

    const bookingRequests = await Promise.all([
      request(baseUrl, "/api/appointments", {
        method: "POST",
        cookie: patientCookie,
        body: { slotId, reason: "Annual checkup" },
      }),
      request(baseUrl, "/api/appointments", {
        method: "POST",
        cookie: otherPatientCookie,
        body: { slotId, reason: "Follow-up" },
      }),
    ]);
    const statuses = bookingRequests.map((response) => response.status).sort();
    assert.deepEqual(statuses, [201, 409]);
    const winnerIndex = bookingRequests.findIndex(
      (response) => response.status === 201,
    );
    const winnerCookie = winnerIndex === 0 ? patientCookie : otherPatientCookie;
    const loserCookie = winnerIndex === 0 ? otherPatientCookie : patientCookie;
    const successfulBooking = await bookingRequests[winnerIndex]!.json();
    const firstAppointmentId = String(
      successfulBooking.data.id ?? successfulBooking.data._id,
    );
    appointmentIds.push(firstAppointmentId);
    assert.equal(
      await AppointmentModel.countDocuments({
        slot: new Types.ObjectId(slotId),
        status: "booked",
      }),
      1,
    );

    const ownerAppointment = await request(
      baseUrl,
      `/api/appointments/${firstAppointmentId}`,
      { cookie: winnerCookie },
    );
    assert.equal(ownerAppointment.status, 200);
    const foreignAppointment = await request(
      baseUrl,
      `/api/appointments/${firstAppointmentId}`,
      { cookie: loserCookie },
    );
    assert.equal(foreignAppointment.status, 404);
    const operatorAppointment = await request(
      baseUrl,
      `/api/appointments/${firstAppointmentId}`,
      { cookie: applicantCookie },
    );
    assert.equal(operatorAppointment.status, 200);
    const foreignOperatorAppointment = await request(
      baseUrl,
      `/api/appointments/${firstAppointmentId}`,
      { cookie: operatorCookie },
    );
    assert.equal(foreignOperatorAppointment.status, 404);

    const bookedSlotUpdate = await request(
      baseUrl,
      `/api/slots/${slotId}`,
      {
        method: "PATCH",
        cookie: applicantCookie,
        body: { endsAt: new Date(slotEnd.getTime() + 20 * 60 * 1000).toISOString() },
      },
    );
    assert.equal(bookedSlotUpdate.status, 409);
    const losingBookingRetry = await request(
      baseUrl,
      "/api/appointments",
      {
        method: "POST",
        cookie: loserCookie,
        body: { slotId },
      },
    );
    assert.equal(losingBookingRetry.status, 409);

    const cancellation = await request(
      baseUrl,
      `/api/appointments/${firstAppointmentId}/cancel`,
      {
        method: "PATCH",
        cookie: winnerCookie,
        body: { reason: "Schedule changed" },
      },
    );
    assert.equal(cancellation.status, 200);
    assert.equal(
      (await SlotModel.findById(slotId).lean())?.status,
      "available",
    );

    const rebooking = await request(baseUrl, "/api/appointments", {
      method: "POST",
      cookie: loserCookie,
      body: { slotId },
    });
    assert.equal(rebooking.status, 201);
    const rebookingBody = await rebooking.json();
    const secondAppointmentId = String(
      rebookingBody.data.id ?? rebookingBody.data._id,
    );
    appointmentIds.push(secondAppointmentId);

    const operatorCompletion = await request(
      baseUrl,
      `/api/appointments/${secondAppointmentId}/status`,
      {
        method: "PATCH",
        cookie: applicantCookie,
        body: { status: "completed" },
      },
    );
    assert.equal(operatorCompletion.status, 200);
    const operatorList = await request(baseUrl, "/api/appointments", {
      cookie: applicantCookie,
    });
    assert.equal(operatorList.status, 200);
    assert.ok(
      (await operatorList.json()).data.some(
        (appointment: { id?: string; _id?: string }) =>
          [appointment.id, appointment._id].includes(secondAppointmentId),
      ),
    );
    const wrongOperatorManagement = await request(
      baseUrl,
      `/api/appointments/${secondAppointmentId}/status`,
      {
        method: "PATCH",
        cookie: operatorCookie,
        body: { status: "completed" },
      },
    );
    assert.equal(wrongOperatorManagement.status, 404);
    const patientList = await request(baseUrl, "/api/appointments", {
      cookie: loserCookie,
    });
    assert.equal(patientList.status, 200);
    assert.ok(
      (await patientList.json()).data.some(
        (appointment: { id?: string; _id?: string }) =>
          [appointment.id, appointment._id].includes(secondAppointmentId),
      ),
    );
    const adminList = await request(baseUrl, "/api/appointments?page=1&limit=10", {
      cookie: adminCookie,
    });
    assert.equal(adminList.status, 200);
    assert.ok((await adminList.json()).pagination.total >= 2);

    const referencedDepartmentDelete = await request(
      baseUrl,
      `/api/departments/${departmentId}`,
      { method: "DELETE", cookie: adminCookie },
    );
    assert.equal(referencedDepartmentDelete.status, 409);

    assert.ok(adminId);
    assert.ok(applicantId);
    assert.ok(rejectedApplicantId);
  } finally {
    const activeServer = server;
    if (activeServer) {
      await new Promise<void>((resolve, reject) => {
        activeServer.close((error) => (error ? reject(error) : resolve()));
        activeServer.closeAllConnections();
      });
    }

    try {
      if (databaseConnected) {
        const testUserIds = userIds;
        await Promise.all([
          AppointmentModel.deleteMany({
            $or: [
              { patientId: { $in: testUserIds } },
              ...(doctorIds.length
                ? [
                    {
                      doctor: {
                        $in: doctorIds.map((id) => new Types.ObjectId(id)),
                      },
                    },
                  ]
                : []),
              ...(slotIds.length
                ? [
                    {
                      slot: {
                        $in: slotIds.map((id) => new Types.ObjectId(id)),
                      },
                    },
                  ]
                : []),
            ],
          }),
          SlotModel.deleteMany({
            $or: [
              {
                _id: {
                  $in: slotIds.map((id) => new Types.ObjectId(id)),
                },
              },
              {
                doctor: {
                  $in: doctorIds.map((id) => new Types.ObjectId(id)),
                },
              },
            ],
          }),
          DoctorModel.deleteMany({
            $or: [
              ...(doctorIds.length
                ? [
                    {
                      _id: {
                        $in: doctorIds.map((id) => new Types.ObjectId(id)),
                      },
                    },
                  ]
                : []),
              ...(testUserIds.length
                ? [{ userId: { $in: testUserIds } }]
                : []),
              { licenseNumber: { $regex: `^PHASE2-${testId}-` } },
            ],
          }),
          DepartmentModel.deleteMany({
            slug: { $in: departmentSlugs },
          }),
        ]);

        for (const email of registeredEmails) {
          const persistedUser = await users.findOne(
            { email },
            { projection: { id: 1, _id: 1 } },
          );
          const userId =
            typeof persistedUser?.id === "string"
              ? persistedUser.id
              : typeof persistedUser?._id === "string"
                ? persistedUser._id
                : undefined;
          if (userId) {
            await database.collection("session").deleteMany({ userId });
            await database.collection("account").deleteMany({ userId });
          }
          await database
            .collection("verification")
            .deleteMany({ identifier: email });
          await users.deleteOne({ email });
        }
      }
    } finally {
      await Promise.all([
        mongoose.disconnect(),
        authModule.authMongoClient.close(),
      ]);
    }
  }
};

test(
  "Phase 2 profiles, directories, Doctor verification, slots, and appointments",
  { skip: mongoTestSkip },
  runPhase2Integration,
);
