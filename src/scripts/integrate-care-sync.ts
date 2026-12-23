import "dotenv/config";

import { MongoClient, ObjectId } from "mongodb";

import {
  authMongoClient,
  connectAuthDatabase,
  getAuth,
} from "../lib/auth.js";

const accounts = [
  {
    name: "CareSync Administrator",
    email: "admin@caresync.com",
    password: "Admin@1234",
    role: "admin",
  },
  {
    name: "CareSync Patient",
    email: "patient@caresync.com",
    password: "Patient@1234",
    role: "user",
  },
  {
    name: "CareSync Demo Doctor",
    email: "doctor@caresync.com",
    password: "Doctor@1234",
    role: "operator",
  },
] as const;

const ensureAccounts = async () => {
  await connectAuthDatabase();
  const auth = getAuth();
  const userCollection = authMongoClient.db("caresync").collection("user");
  const ensured: Record<string, { id: string; role: string }> = {};

  for (const account of accounts) {
    const existing = await userCollection.findOne({ email: account.email });
    if (existing) {
      const id = String(existing.id ?? existing._id);
      if (existing.role !== account.role) {
        await userCollection.updateOne(
          { _id: existing._id },
          { $set: { role: account.role } },
        );
      }
      ensured[account.email] = { id, role: account.role };
      continue;
    }

    const created = await auth.api.createUser({
      body: {
        name: account.name,
        email: account.email,
        password: account.password,
        role: account.role,
      },
    });
    ensured[account.email] = { id: created.user.id, role: account.role };
  }

  return ensured;
};

const ensureDoctorLink = async (
  doctorUserId: string,
  nativeClient: MongoClient,
) => {
  const db = nativeClient.db("caresync");
  const doctors = db.collection("doctors");
  const departments = db.collection("departments");
  let department = await departments.findOne({ isActive: true });
  if (!department) {
    const departmentResult = await departments.insertOne({
      name: "General Medicine",
      slug: "general-medicine",
      description: "General medical consultations.",
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    department = { _id: departmentResult.insertedId };
  }
  const demoProfile = {
    firstName: "CareSync",
    lastName: "Demo Doctor",
    email: "doctor@caresync.com",
    phone: "+880000000000",
    licenseNumber: "DEMO-CARESYNC-DOCTOR",
    specialization: "General Medicine",
    department: department._id,
    userId: doctorUserId,
    isDemo: false,
    isActive: true,
    registrationStatus: "approved",
    verificationStatus: "verified",
    consultationFee: 1500,
    consultationModes: ["online", "in_person"],
  };
  await doctors.updateOne(
    { email: "doctor@caresync.com" },
    {
      $set: demoProfile,
      $setOnInsert: { createdAt: new Date(), updatedAt: new Date() },
    },
    { upsert: true },
  );
};

const ensureStatusesAndSlots = async (nativeClient: MongoClient) => {
  const db = nativeClient.db("caresync");
  const doctors = db.collection("doctors");
  const slots = db.collection("slots");
  const doctorRecords = await doctors
    .find({ demoDataKey: { $exists: true } })
    .toArray();

  if (doctorRecords.length !== 12) {
    throw new Error(
      `Expected 12 CareSync doctors with demoDataKey; found ${doctorRecords.length}.`,
    );
  }

  await doctors.updateMany(
    { demoDataKey: { $exists: true } },
    {
      $set: {
        isDemo: false,
        isActive: true,
        registrationStatus: "approved",
        verificationStatus: "verified",
      },
    },
  );

  await slots.createIndex(
    { doctor: 1, startsAt: 1 },
    { unique: true },
  );

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  let createdOrUpdated = 0;
  for (const doctor of doctorRecords) {
    for (let day = 1; day <= 7; day += 1) {
      for (const [hour, mode] of [
        [10, "online"],
        [15, "in_person"],
      ] as const) {
        const startsAt = new Date(today);
        startsAt.setUTCDate(today.getUTCDate() + day);
        startsAt.setUTCHours(hour, 0, 0, 0);
        const endsAt = new Date(startsAt.getTime() + 30 * 60 * 1000);
        const result = await slots.updateOne(
          { doctor: new ObjectId(String(doctor._id)), startsAt },
          {
            $setOnInsert: {
              doctor: new ObjectId(String(doctor._id)),
              startsAt,
              endsAt,
              consultationFee: doctor.consultationFee,
              mode,
              status: "available",
              createdAt: new Date(),
              updatedAt: new Date(),
            },
          },
          { upsert: true },
        );
        createdOrUpdated += result.upsertedCount + result.modifiedCount;
      }
    }
  }

  return createdOrUpdated;
};

const run = async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is required.");
  }

  const nativeClient = new MongoClient(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 15_000,
  });
  try {
    await nativeClient.connect();
    const accountsEnsured = await ensureAccounts();
    await ensureDoctorLink(
      accountsEnsured["doctor@caresync.com"]!.id,
      nativeClient,
    );
    const slotChanges = await ensureStatusesAndSlots(nativeClient);
    console.log(
      `CareSync integration complete: accounts=3, slot changes=${slotChanges}.`,
    );
  } finally {
    await authMongoClient.close();
    await nativeClient.close();
  }
};

void run().catch((error: unknown) => {
  console.error(
    "CareSync integration failed:",
    error instanceof Error ? error.message : "Unknown error",
  );
  process.exitCode = 1;
});
