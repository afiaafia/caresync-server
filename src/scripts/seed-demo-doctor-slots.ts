import "dotenv/config";

import { MongoClient, ObjectId } from "mongodb";

import { resolveCareSyncMongoTarget } from "./demo-seed-config.js";

const seedDemoDoctorSlots = async (): Promise<void> => {
  const { uri, databaseName } = resolveCareSyncMongoTarget(process.env.MONGODB_URI);
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 15_000 });
  try {
    await client.connect();
    const db = client.db(databaseName);
    const doctor = await db.collection("doctors").findOne({ email: "doctor@caresync.com" });
    if (!doctor) throw new Error("doctor@caresync.com doctor profile was not found.");

    const slots = db.collection("slots");
    const existingCount = await slots.countDocuments({ doctor: new ObjectId(String(doctor._id)) });
    if (existingCount > 0) {
      console.log(JSON.stringify({ seeded: 0, existing: existingCount }));
      return;
    }

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const schedule = [
      [1, 9, "online", "available"],
      [1, 14, "in_person", "booked"],
      [2, 10, "in_person", "available"],
      [3, 11, "online", "available"],
      [4, 16, "online", "booked"],
      [5, 9, "in_person", "available"],
      [6, 13, "online", "available"],
      [7, 15, "in_person", "booked"],
      [8, 10, "online", "available"],
    ] as const;

    const documents = schedule.map(([day, hour, mode, status]) => {
      const startsAt = new Date(today);
      startsAt.setUTCDate(today.getUTCDate() + day);
      startsAt.setUTCHours(hour, 0, 0, 0);
      return {
        doctor: new ObjectId(String(doctor._id)),
        startsAt,
        endsAt: new Date(startsAt.getTime() + 30 * 60 * 1000),
        consultationFee: 1500,
        mode,
        status,
        ...(status === "booked" ? { bookedBy: "demo-patient" } : {}),
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    });

    const result = await slots.insertMany(documents);
    console.log(JSON.stringify({ seeded: result.insertedCount, existing: 0 }));
  } finally {
    await client.close();
  }
};

void seedDemoDoctorSlots().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Unknown slot seed error.");
  process.exitCode = 1;
});
