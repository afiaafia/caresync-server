import "dotenv/config";

import { MongoClient } from "mongodb";

import { resolveCareSyncMongoTarget } from "./demo-seed-config.js";

const updateDemoDoctor = async (): Promise<void> => {
  const { uri, databaseName } = resolveCareSyncMongoTarget(process.env.MONGODB_URI);
  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 15_000,
    connectTimeoutMS: 15_000,
  });

  try {
    await client.connect();
    const db = client.db(databaseName);
    const users = db.collection("user");
    const doctors = db.collection("doctors");

    const user = await users.findOne({ email: "doctor@caresync.com" });
    if (!user) throw new Error("Demo doctor auth user doctor@caresync.com was not found.");
    const userId = String(user.id ?? user._id);

    const template = await doctors.findOne({
      isDemo: { $ne: true },
      isActive: true,
      registrationStatus: "approved",
      verificationStatus: "verified",
    });

    const baseProfile = template
      ? { ...template }
      : {
          firstName: "CareSync",
          lastName: "Demo Doctor",
          phone: "+880000000000",
          specialization: "General Medicine",
          consultationFee: 1500,
          consultationModes: ["online", "in_person"],
          professionalTitle: "Consultant",
          qualifications: [],
          yearsOfExperience: 0,
          languages: ["English", "Bangla"],
          location: "Dhaka",
          isSuspended: false,
        };

    for (const field of [
      "_id",
      "id",
      "userId",
      "email",
      "firstName",
      "lastName",
      "phone",
      "licenseNumber",
      "createdAt",
      "updatedAt",
      "demoDataKey",
    ]) {
      delete (baseProfile as Record<string, unknown>) [field];
    }

    const department =
      template?.department ??
      (await db.collection("departments").findOne({ isActive: true }))?._id;
    if (!department) throw new Error("An active department is required.");

    const profile = {
      ...baseProfile,
      firstName: "CareSync",
      lastName: "Demo Doctor",
      email: "doctor@caresync.com",
      phone: "+880000000000",
      licenseNumber: "DEMO-CARESYNC-DOCTOR",
      specialization: typeof baseProfile.specialization === "string"
        ? baseProfile.specialization
        : "General Medicine",
      department,
      userId,
      isDemo: false,
      isActive: true,
      registrationStatus: "approved",
      verificationStatus: "verified",
      suspendedByAdmin: false,
      updatedAt: new Date(),
    };

    const result = await doctors.updateOne(
      { email: "doctor@caresync.com" },
      { $set: profile, $setOnInsert: { createdAt: new Date() } },
      { upsert: true },
    );

    const saved = await doctors.findOne({ email: "doctor@caresync.com" });
    if (
      !saved ||
      String(saved.userId) !== userId ||
      saved.isActive !== true ||
      saved.registrationStatus !== "approved" ||
      saved.verificationStatus !== "verified"
    ) {
      throw new Error("Demo doctor profile verification failed.");
    }

    console.log(
      JSON.stringify({
        matched: result.matchedCount,
        modified: result.modifiedCount,
        upserted: Boolean(result.upsertedId),
        doctorId: String(saved._id),
        userId,
        email: "doctor@caresync.com",
        name: "CareSync Demo Doctor",
        statuses: {
          isActive: saved.isActive,
          registrationStatus: saved.registrationStatus,
          verificationStatus: saved.verificationStatus,
        },
      }),
    );
  } finally {
    await client.close();
  }
};

void updateDemoDoctor().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Unknown update error.");
  process.exitCode = 1;
});
