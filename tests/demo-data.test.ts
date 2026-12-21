import assert from "node:assert/strict";
import test from "node:test";

import {
  demoDepartments,
  demoDoctors,
  unsplashLicenseUrl,
} from "../src/scripts/demo-data.js";
import { resolveCareSyncMongoTarget } from "../src/scripts/demo-seed-config.js";

test("demo catalog contains six departments and two disclosed profiles per department", () => {
  assert.equal(demoDepartments.length, 6);
  assert.equal(demoDoctors.length, 12);
  assert.equal(new Set(demoDoctors.map((doctor) => doctor.email)).size, 12);
  assert.equal(
    new Set([
      ...demoDepartments.map((department) => department.image.photoId),
      ...demoDoctors.map((doctor) => doctor.image.photoId),
    ]).size,
    18,
  );
  assert.equal(
    new Set(demoDoctors.map((doctor) => doctor.department)).size,
    6,
  );
  assert.ok(demoDoctors.every((doctor) => doctor.email.endsWith("@example.invalid")));
  assert.ok(
    demoDoctors.every(
      (doctor) =>
        doctor.qualifications.every((qualification) =>
          qualification.includes("(demo)"),
        ) &&
        doctor.bio.toLowerCase().includes("not a real clinician") &&
        doctor.bio.toLowerCase().includes("not bookable"),
    ),
  );
  assert.equal(unsplashLicenseUrl, "https://unsplash.com/license");
});

test("demo seeder requires the explicit main MongoDB URI and fixes the database name", () => {
  assert.throws(
    () => resolveCareSyncMongoTarget(undefined),
    /MONGODB_URI is required/,
  );
  assert.throws(
    () => resolveCareSyncMongoTarget("https://example.test/caresync"),
    /mongodb:\/\/ or mongodb\+srv:\/\//,
  );
  assert.deepEqual(
    resolveCareSyncMongoTarget("mongodb://localhost:27017/other"),
    {
      uri: "mongodb://localhost:27017/other",
      databaseName: "caresync",
    },
  );
});
