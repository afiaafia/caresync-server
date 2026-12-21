import "dotenv/config";

import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { MongoClient, ObjectId, type Collection, type Document } from "mongodb";

import {
  demoDepartments,
  demoDoctors,
  unsplashLicenseUrl,
} from "./demo-data.js";
import { resolveCareSyncMongoTarget } from "./demo-seed-config.js";
import {
  getDemoImageLicenseUrl,
  getDemoImageSourceUrl,
  resolveDemoImageUrl,
} from "./demo-images.js";
import { auditDemoDatabase } from "./demo-integrity.js";

const idForKey = (key: string): ObjectId =>
  new ObjectId(createHash("sha256").update(key).digest("hex").slice(0, 24));

const asObjectId = (id: unknown): ObjectId => {
  if (id instanceof ObjectId) return id;
  if (typeof id === "string" && ObjectId.isValid(id)) return new ObjectId(id);
  throw new Error("A demo record has an invalid MongoDB _id.");
};

const verifyDataSet = (): void => {
  if (demoDepartments.length !== 6 || demoDoctors.length !== 12) {
    throw new Error("The demo dataset must contain exactly six departments and twelve doctors.");
  }

  const departmentKeys = new Set(demoDepartments.map(({ slug }) => slug));
  const doctorKeys = new Set(demoDoctors.map(({ key }) => key));
  const emails = new Set(demoDoctors.map(({ email }) => email));
  const photoIds = [
    ...demoDepartments.map(({ image }) => image.photoId),
    ...demoDoctors.map(({ image }) => image.photoId),
  ];
  const doctorCounts = new Map<string, number>();

  for (const doctor of demoDoctors) {
    if (!departmentKeys.has(doctor.department)) {
      throw new Error(`Demo doctor ${doctor.key} references an unknown department.`);
    }
    if (!doctor.email.endsWith("@example.invalid")) {
      throw new Error(`Demo doctor ${doctor.key} must use a reserved non-deliverable email.`);
    }
    if (
      doctor.qualifications.some((qualification) => !qualification.includes("(demo)")) ||
      !doctor.bio.toLowerCase().includes("not a real clinician") ||
      !doctor.bio.toLowerCase().includes("not verified") ||
      !doctor.bio.toLowerCase().includes("not bookable")
    ) {
      throw new Error(`Demo doctor ${doctor.key} is missing the fictional-profile disclosure.`);
    }
    doctorCounts.set(
      doctor.department,
      (doctorCounts.get(doctor.department) ?? 0) + 1,
    );
  }

  if (
    doctorKeys.size !== demoDoctors.length ||
    emails.size !== demoDoctors.length ||
    new Set(photoIds).size !== photoIds.length ||
    [...doctorCounts.values()].some((count) => count !== 2)
  ) {
    throw new Error("The demo dataset contains duplicate keys, emails, images, or uneven departments.");
  }
};

const assertNoConflictingRecords = async (
  departments: Collection<Document>,
  doctors: Collection<Document>,
  users: Collection<Document>,
): Promise<void> => {
  for (const department of demoDepartments) {
    const [byKey, byId, byNameOrSlug] = await Promise.all([
      departments.findOne({ demoDataKey: department.key }),
      departments.findOne({ _id: idForKey(department.key) }),
      departments.findOne({
        $or: [{ name: department.name }, { slug: department.slug }],
      }),
    ]);
    if (
      (byKey && byKey.isDemo !== true) ||
      (byId &&
        (byId.isDemo !== true || byId.demoDataKey !== department.key)) ||
      (byNameOrSlug &&
        (byNameOrSlug.isDemo !== true ||
          byNameOrSlug.demoDataKey !== department.key))
    ) {
      throw new Error(
        `A non-demo or differently keyed department conflicts with ${department.name}; no records were changed.`,
      );
    }
  }

  for (const doctor of demoDoctors) {
    const licenseNumber = `DEMO-NOT-A-LICENSE-${doctor.key
      .replace(/^doctor-/, "")
      .toUpperCase()}`;
    const [
      byKey,
      byId,
      byEmail,
      byLicense,
      userByKey,
      userById,
      userByEmail,
    ] =
      await Promise.all([
      doctors.findOne({ demoDataKey: doctor.key }),
      doctors.findOne({ _id: idForKey(doctor.key) }),
      doctors.findOne({ email: doctor.email }),
      doctors.findOne({ licenseNumber }),
      users.findOne({ demoDataKey: `user-${doctor.key}` }),
      users.findOne({ _id: idForKey(`user-${doctor.key}`) }),
      users.findOne({ email: doctor.email }),
    ]);
    if (
      (byKey && byKey.isDemo !== true) ||
      (byId && (byId.isDemo !== true || byId.demoDataKey !== doctor.key)) ||
      (byEmail &&
        (byEmail.isDemo !== true || byEmail.demoDataKey !== doctor.key)) ||
      (byLicense &&
        (byLicense.isDemo !== true || byLicense.demoDataKey !== doctor.key)) ||
      (userByKey &&
        (userByKey.isDemo !== true ||
          userByKey.demoDataKey !== `user-${doctor.key}`)) ||
      (userById &&
        (userById.isDemo !== true ||
          userById.demoDataKey !== `user-${doctor.key}`)) ||
      (userByEmail &&
        (userByEmail.isDemo !== true ||
          userByEmail.demoDataKey !== `user-${doctor.key}`))
    ) {
      throw new Error(
        `A non-demo record conflicts with ${doctor.key}; no records were changed.`,
      );
    }
  }
};

const writeIdempotently = async (
  collection: Collection<Document>,
  key: string,
  id: ObjectId,
  fields: Document,
): Promise<{ inserted: boolean; id: ObjectId }> => {
  const existing = await collection.findOne({ demoDataKey: key });
  if (existing && existing.isDemo !== true) {
    throw new Error(`Record ${key} exists but is not marked as demo.`);
  }

  const now = new Date();
  if (!existing) {
    await collection.insertOne({
      _id: id,
      ...fields,
      demoDataKey: key,
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    });
    return { inserted: true, id };
  }

  const changes = Object.fromEntries(
    Object.entries(fields).filter(
      ([field, value]) => !isDeepStrictEqual(existing[field], value),
    ),
  );
  if (Object.keys(changes).length) {
    await collection.updateOne(
      { _id: existing._id, isDemo: true, demoDataKey: key },
      { $set: { ...changes, updatedAt: now } },
    );
  }
  return { inserted: false, id: asObjectId(existing._id) };
};

const getImageUrl = async (
  current: Document | null,
  image: (typeof demoDoctors)[number]["image"],
  aspect: "portrait" | "landscape",
  filename: string,
  apiKey: string,
  forceRefresh = false,
): Promise<string> =>
  resolveDemoImageUrl(
    image,
    aspect,
    forceRefresh
      ? undefined
      : current?.avatarSourceUrl === getDemoImageSourceUrl(image)
        ? current?.imageUrl ?? current?.avatarUrl
        : undefined,
    filename,
    apiKey,
  );

const seed = async (): Promise<void> => {
  verifyDataSet();
  const { uri, databaseName } = resolveCareSyncMongoTarget(
    process.env.MONGODB_URI,
  );
  const apiKey = process.env.IMGBB_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("IMGBB_API_KEY is required to populate demo images.");
  }

  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 15_000,
    connectTimeoutMS: 15_000,
  });
  try {
    await client.connect();
    const database = client.db(databaseName);
    const departments = database.collection("departments");
    const doctors = database.collection("doctors");
    const users = database.collection("user");

    await assertNoConflictingRecords(departments, doctors, users);
    await Promise.all([
      departments.createIndex(
        { demoDataKey: 1 },
        { unique: true, sparse: true },
      ),
      doctors.createIndex(
        { demoDataKey: 1 },
        { unique: true, sparse: true },
      ),
      users.createIndex(
        { demoDataKey: 1 },
        { unique: true, sparse: true },
      ),
    ]);

    const departmentIds = new Map<string, ObjectId>();
    const imageUrls: string[] = [];

    for (const department of demoDepartments) {
      const current = await departments.findOne({
        demoDataKey: department.key,
      });
      const imageUrl = await getImageUrl(
        current,
        department.image,
        "landscape",
        `caresync-demo-department-${department.slug}.jpg`,
        apiKey,
      );
      imageUrls.push(imageUrl);
      const saved = await writeIdempotently(
        departments,
        department.key,
        idForKey(department.key),
        {
          name: department.name,
          slug: department.slug,
          description: department.description,
          imageUrl,
          imageSourceUrl: getDemoImageSourceUrl(department.image),
          imageLicenseUrl: getDemoImageLicenseUrl(),
          isActive: true,
        },
      );
      departmentIds.set(department.slug, saved.id);
    }

    for (const doctor of demoDoctors) {
      const current = await doctors.findOne({ demoDataKey: doctor.key });
      const avatarUrl = await getImageUrl(
        current,
        doctor.image,
        "landscape",
        `caresync-demo-${doctor.key}.jpg`,
        apiKey,
        true,
      );
      imageUrls.push(avatarUrl);

      const userKey = `user-${doctor.key}`;
      const email = doctor.email;
      const currentUser = await users.findOne({ demoDataKey: userKey });
      const user = await writeIdempotently(
        users,
        userKey,
        idForKey(userKey),
        {
          name: `${doctor.firstName} ${doctor.lastName}`,
          email,
          emailVerified: false,
          image: avatarUrl,
          role: "user",
        },
      );
      const departmentId = departmentIds.get(doctor.department);
      if (!departmentId) {
        throw new Error(`Department ${doctor.department} was not seeded.`);
      }

      try {
        await writeIdempotently(
          doctors,
          doctor.key,
          idForKey(doctor.key),
          {
            firstName: doctor.firstName,
            lastName: doctor.lastName,
            email,
            phone: doctor.phone,
            licenseNumber: `DEMO-NOT-A-LICENSE-${doctor.key
              .replace(/^doctor-/, "")
              .toUpperCase()}`,
            specialization: doctor.specialization,
            department: departmentId,
            userId: user.id.toHexString(),
            professionalTitle: doctor.professionalTitle,
            qualifications: doctor.qualifications,
            yearsOfExperience: doctor.yearsOfExperience,
            consultationFee: doctor.consultationFee,
            consultationModes: doctor.consultationModes,
            clinicAffiliation: doctor.clinicAffiliation,
            languages: doctor.languages,
            bio: doctor.bio,
            location: doctor.location,
            avatarUrl,
            avatarSourceUrl: getDemoImageSourceUrl(doctor.image),
            avatarLicenseUrl: unsplashLicenseUrl,
            registrationStatus: "pending",
            verificationStatus: "pending",
            isActive: false,
            suspendedByAdmin: false,
            documents: [],
          },
        );
      } catch (error) {
        if (user.inserted && !currentUser) {
          await users.deleteOne({
            _id: user.id,
            isDemo: true,
            demoDataKey: userKey,
          });
        }
        throw error;
      }
    }

    if (new Set(imageUrls).size !== 18) {
      throw new Error("Demo image URLs must be distinct across all seeded records.");
    }

    const report = await auditDemoDatabase(database);

    console.log(
      `Demo seed complete in ${databaseName}: ${report.departments} departments, ${report.doctors} pending/unverified/non-bookable doctors, ${report.validUserReferences} valid user references, ${report.validDepartmentReferences} valid department references, and ${report.validImageUrls} verified ImgBB image URLs.`,
    );
    console.log(
      `Image license: Unsplash License (${unsplashLicenseUrl}); demo identities, credentials, and registration numbers are fictional.`,
    );
  } finally {
    await client.close();
  }
};

void seed().catch((error: unknown) => {
  const message =
    error instanceof Error ? error.message : "An unknown error occurred.";
  const safeMessage = message.replace(
    /mongodb(?:\+srv)?:\/\/[^\s@]+@[^\s)]+/gi,
    "mongodb://[redacted]",
  );
  console.error(`Demo seeding failed: ${safeMessage}`);
  process.exitCode = 1;
});
