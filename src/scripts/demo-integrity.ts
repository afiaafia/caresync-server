import { ObjectId, type Db, type Document } from "mongodb";

import { demoDepartments, demoDoctors, unsplashLicenseUrl } from "./demo-data.js";
import { verifyHostedImageUrl } from "./demo-images.js";

export interface DemoIntegrityReport {
  departments: number;
  doctors: number;
  users: number;
  validUserReferences: number;
  validDepartmentReferences: number;
  imgBBImageUrls: number;
  validImageUrls: number;
  activeDemoDoctors: number;
  bookingEligibleDemoDoctors: number;
}

const isString = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

const assertTrue: (condition: unknown, message: string) => asserts condition = (
  condition,
  message,
) => {
  if (!condition) throw new Error(`Demo database integrity check failed: ${message}`);
};

const isValidSource = (value: unknown): value is string => {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "images.unsplash.com";
  } catch {
    return false;
  }
};

export const auditDemoDatabase = async (
  database: Db,
): Promise<DemoIntegrityReport> => {
  const departmentCollection = database.collection<Document>("departments");
  const doctorCollection = database.collection<Document>("doctors");
  const userCollection = database.collection<Document>("user");

  const [departments, doctors] = await Promise.all([
    departmentCollection
      .find({ isDemo: true, demoDataKey: { $exists: true } })
      .toArray(),
    doctorCollection
      .find({ isDemo: true, demoDataKey: { $exists: true } })
      .toArray(),
  ]);
  const departmentKeys = new Set(departments.map((item) => item.demoDataKey));
  const departmentIds = new Set(departments.map((item) => String(item._id)));
  const expectedDoctorKeys = demoDoctors.map(({ key }) => key);
  const expectedDepartmentKeys = demoDepartments.map(({ key }) => key);

  assertTrue(departments.length === 6, `expected 6 demo departments, found ${departments.length}`);
  assertTrue(doctors.length === 12, `expected 12 demo doctors, found ${doctors.length}`);
  assertTrue(
    expectedDepartmentKeys.every((key) => departmentKeys.has(key)),
    "one or more expected department records are missing",
  );
  assertTrue(
    expectedDoctorKeys.every((key) => doctors.some((doctor) => doctor.demoDataKey === key)),
    "one or more expected doctor records are missing",
  );

  const userKeys = demoDoctors.map(({ key }) => `user-${key}`);
  const users = await userCollection
    .find({ isDemo: true, demoDataKey: { $in: userKeys } })
    .toArray();
  const usersById = new Map(users.map((user) => [String(user._id), user]));
  const doctorUserIds = new Set<string>();
  const departmentReferenceIds = new Set<string>();
  const departmentDoctorCounts = new Map<string, number>();
  const imageUrls: string[] = [];
  let validUserReferences = 0;
  let validDepartmentReferences = 0;
  let activeDemoDoctors = 0;
  let bookingEligibleDemoDoctors = 0;

  assertTrue(users.length === 12, `expected 12 demo user records, found ${users.length}`);

  for (const department of departments) {
    const matchingSeed = demoDepartments.find(
      (item) => item.key === department.demoDataKey,
    );
    assertTrue(matchingSeed !== undefined, "unexpected demo department key found");
    assertTrue(
      department.name === matchingSeed.name &&
        department.slug === matchingSeed.slug &&
        department.isActive === true,
      `department ${matchingSeed.slug} is incomplete or inactive`,
    );
    assertTrue(isString(department.description), `department ${matchingSeed.slug} is missing a description`);
    assertTrue(isValidSource(department.imageSourceUrl), `department ${matchingSeed.slug} has an invalid source URL`);
    assertTrue(department.imageLicenseUrl === unsplashLicenseUrl, `department ${matchingSeed.slug} has incorrect image license metadata`);
    imageUrls.push(String(department.imageUrl ?? ""));
  }

  for (const doctor of doctors) {
    const matchingSeed = demoDoctors.find((item) => item.key === doctor.demoDataKey);
    assertTrue(matchingSeed !== undefined, "unexpected demo doctor key found");
    const requiredDoctorFields = [
      doctor.firstName,
      doctor.lastName,
      doctor.email,
      doctor.phone,
      doctor.professionalTitle,
      doctor.specialization,
      doctor.bio,
      doctor.location,
      doctor.clinicAffiliation,
    ];
    assertTrue(
      requiredDoctorFields.every(isString) &&
        Array.isArray(doctor.qualifications) &&
        doctor.qualifications.length > 0 &&
        Array.isArray(doctor.consultationModes) &&
        doctor.consultationModes.length > 0 &&
        Array.isArray(doctor.languages) &&
        doctor.languages.length > 0 &&
        Number.isFinite(doctor.yearsOfExperience) &&
        Number.isFinite(doctor.consultationFee),
      `doctor ${matchingSeed.key} is missing a required profile field`,
    );
    assertTrue(
      doctor.registrationStatus === "pending" &&
        doctor.verificationStatus === "pending" &&
        doctor.isActive === false &&
        doctor.licenseNumber === `DEMO-NOT-A-LICENSE-${matchingSeed.key
          .replace(/^doctor-/, "")
          .toUpperCase()}`,
      `doctor ${matchingSeed.key} has unsafe verification, activity, or license data`,
    );
    assertTrue(
      doctor.bio.toLowerCase().includes("not bookable"),
      `doctor ${matchingSeed.key} is missing the non-bookable disclaimer`,
    );
    assertTrue(isValidSource(doctor.avatarSourceUrl), `doctor ${matchingSeed.key} has an invalid source URL`);
    assertTrue(doctor.avatarLicenseUrl === unsplashLicenseUrl, `doctor ${matchingSeed.key} has incorrect image license metadata`);

    const userId = String(doctor.userId ?? "");
    assertTrue(!doctorUserIds.has(userId), "multiple demo doctors share a user reference");
    doctorUserIds.add(userId);
    const user = ObjectId.isValid(userId) ? usersById.get(userId) : undefined;
    assertTrue(
      user !== undefined &&
        user.email === doctor.email &&
        user.name === `${doctor.firstName} ${doctor.lastName}` &&
        user.image === doctor.avatarUrl &&
        user.role === "user" &&
        user.emailVerified === false,
      `doctor ${matchingSeed.key} has no matching non-privileged demo user`,
    );
    validUserReferences += 1;

    const departmentId = String(doctor.department ?? "");
    assertTrue(departmentIds.has(departmentId), `doctor ${matchingSeed.key} references a non-demo department`);
    departmentReferenceIds.add(departmentId);
    departmentDoctorCounts.set(
      departmentId,
      (departmentDoctorCounts.get(departmentId) ?? 0) + 1,
    );
    validDepartmentReferences += 1;
    imageUrls.push(String(doctor.avatarUrl ?? ""));

    if (doctor.isActive === true) activeDemoDoctors += 1;
    if (
      doctor.isActive === true &&
      doctor.registrationStatus === "approved" &&
      doctor.verificationStatus === "verified"
    ) {
      bookingEligibleDemoDoctors += 1;
    }
  }

  assertTrue(
    departmentReferenceIds.size === 6 &&
      [...departmentDoctorCounts.values()].every((count) => count === 2),
    "demo profiles must be evenly distributed across all six departments",
  );
  assertTrue(
    imageUrls.length === 18 &&
      imageUrls.every((url) => {
        try {
          const parsed = new URL(url);
          return parsed.protocol === "https:" && parsed.hostname === "i.ibb.co";
        } catch {
          return false;
        }
      }) &&
      new Set(imageUrls).size === 18,
    "demo image URLs must be 18 distinct HTTPS ImgBB URLs",
  );

  const validImages = await Promise.all(imageUrls.map(verifyHostedImageUrl));
  const validImageUrls = validImages.filter(Boolean).length;
  assertTrue(validImageUrls === 18, `only ${validImageUrls} of 18 ImgBB URLs loaded successfully`);
  assertTrue(activeDemoDoctors === 0, "demo doctors must remain inactive");
  assertTrue(bookingEligibleDemoDoctors === 0, "demo doctors must never be booking eligible");

  return {
    departments: departments.length,
    doctors: doctors.length,
    users: users.length,
    validUserReferences,
    validDepartmentReferences,
    imgBBImageUrls: imageUrls.length,
    validImageUrls,
    activeDemoDoctors,
    bookingEligibleDemoDoctors,
  };
};
