import assert from "node:assert/strict";
import { test } from "node:test";

import { rateAppointmentSchema, updateAppointmentStatusSchema } from "../src/modules/appointments/appointment.validation.js";
import { createSlotSchema } from "../src/modules/slots/slot.validation.js";
import {
  createSupportTicketSchema,
  updateSupportTicketSchema,
} from "../src/modules/support/support.validation.js";
import {
  doctorListQuerySchema,
  doctorRegistrationSchema,
  updateDoctorProfileSchema,
} from "../src/modules/doctors/doctor.validation.js";
import {
  APPROVED_DOCTOR_FILTER,
  VERIFIED_DOCTOR_FILTER,
} from "../src/modules/doctors/models/doctor.model.js";
import { updateDepartmentSchema } from "../src/modules/departments/department.validation.js";

test("support tickets validate contact details and bound user-submitted content", () => {
  const valid = createSupportTicketSchema.safeParse({
    name: "CareSync Patient",
    email: "patient@example.com",
    subject: "Appointment question",
    message: "I need help with an upcoming appointment.",
  });
  assert.equal(valid.success, true);

  const invalid = createSupportTicketSchema.safeParse({
    name: "x",
    email: "not-an-email",
    subject: "",
    message: "help",
  });
  assert.equal(invalid.success, false);
});

test("support ticket status is restricted to triage states", () => {
  assert.equal(updateSupportTicketSchema.safeParse({ status: "resolved" }).success, true);
  assert.equal(updateSupportTicketSchema.safeParse({ status: "deleted" }).success, false);
});

test("slots accept configured visit modes and fees", () => {
  const valid = createSlotSchema.safeParse({
    startsAt: "2030-01-01T10:00:00.000Z",
    endsAt: "2030-01-01T10:30:00.000Z",
    consultationFee: 1200,
    mode: "online",
  });
  assert.equal(valid.success, true);

  const invalid = createSlotSchema.safeParse({
    startsAt: "2030-01-01T10:00:00.000Z",
    endsAt: "2030-01-01T10:30:00.000Z",
    consultationFee: -1,
    mode: "phone",
  });
  assert.equal(invalid.success, false);
});

test("operator attendance and consent-based public reviews validate explicitly", () => {
  assert.equal(
    updateAppointmentStatusSchema.safeParse({ status: "in_progress" }).success,
    true,
  );
  assert.equal(
    updateAppointmentStatusSchema.safeParse({ status: "unknown" }).success,
    false,
  );
  assert.deepEqual(
    rateAppointmentSchema.parse({ rating: 5 }),
    { rating: 5, review: "", publishReview: false },
  );
  assert.equal(
    rateAppointmentSchema.safeParse({
      rating: 5,
      review: "Helpful care team.",
      publishReview: true,
    }).success,
    true,
  );
});

test("doctor profile inputs validate professional details without accepting protected status fields", () => {
  const registration = doctorRegistrationSchema.safeParse({
    firstName: "Ada",
    lastName: "Care",
    phone: "+8801000000000",
    licenseNumber: "REG-123",
    specialization: "Cardiology",
    professionalTitle: "Consultant Cardiologist",
    qualifications: ["MD", "Board-certified"],
    departmentId: "507f1f77bcf86cd799439011",
    yearsOfExperience: 8,
    consultationFee: 1200,
    consultationModes: ["online", "in_person"],
    clinicAffiliation: "CareSync Clinic",
    languages: ["English", "Bangla"],
  });
  assert.equal(registration.success, true);

  const invalidRegistration = doctorRegistrationSchema.safeParse({
    firstName: "Ada",
    lastName: "Care",
    phone: "+8801000000000",
    licenseNumber: "REG-123",
    specialization: "Cardiology",
    professionalTitle: "Consultant",
    qualifications: [],
    departmentId: "507f1f77bcf86cd799439011",
    yearsOfExperience: 8,
    consultationFee: 1200,
    consultationModes: [],
  });
  assert.equal(invalidRegistration.success, false);

  const update = updateDoctorProfileSchema.parse({
    consultationFee: 1500,
    verificationStatus: "verified",
    registrationStatus: "approved",
    licenseNumber: "ATTEMPTED-CHANGE",
    userId: "attacker-controlled",
  });
  assert.deepEqual(update, { consultationFee: 1500 });
});

test("doctor discovery validates rating sort and public eligibility is explicit", () => {
  assert.equal(doctorListQuerySchema.safeParse({ sort: "rating_desc" }).success, true);
  assert.deepEqual(VERIFIED_DOCTOR_FILTER, { verificationStatus: "verified" });
  assert.deepEqual(APPROVED_DOCTOR_FILTER, {
    registrationStatus: "approved",
    verificationStatus: "verified",
  });
  assert.deepEqual(
    updateDepartmentSchema.parse({
      description: "Updated department details",
      imageUrl: "https://untrusted.example/photo.jpg",
    }),
    { description: "Updated department details" },
  );
});
