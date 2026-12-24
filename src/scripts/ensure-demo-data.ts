import { MongoClient } from "mongodb";

import {
  authMongoClient,
  connectAuthDatabase,
  getAuth,
} from "../lib/auth.js";
import { seedDemoData } from "./seed-demo-data.js";

const accounts = [
  { name: "CareSync Administrator", email: "admin@caresync.com", password: "Admin@1234", role: "admin" },
  { name: "CareSync Patient", email: "patient@caresync.com", password: "Password123!", role: "user" },
  { name: "CareSync Demo Doctor", email: "doctor@caresync.com", password: "Doctor@1234", role: "operator" },
] as const;

export const ensureDemoData = async (): Promise<void> => {
  await connectAuthDatabase();
  const authDb = authMongoClient.db("caresync");
  const patientExists = await authDb.collection("user").findOne({ email: "patient@caresync.com" });
  if (!patientExists) await seedDemoData();
  const auth = getAuth();

  for (const account of accounts) {
    let existing = await authDb.collection("user").findOne({ email: account.email });
    if (existing) {
      await authDb.collection("user").updateOne(
        { _id: existing._id },
        { $set: { role: account.role } },
      );
    } else {
      await auth.api.createUser({
        body: {
          name: account.name,
          email: account.email,
          password: account.password,
          role: account.role,
        },
      });
      existing = await authDb.collection("user").findOne({ email: account.email });
    }

    if (!existing) throw new Error(`Demo account ${account.email} was not created.`);
    const userId = String(existing.id ?? existing._id);
    const authContext = await auth.$context;
    const password = await (authContext.password.hash as (password: string) => Promise<string>)(account.password);
    const credentialAccount = await authDb.collection("account").findOne({
      providerId: "credential",
      userId,
    });
    if (credentialAccount) {
      await authDb.collection("account").updateOne(
        { _id: credentialAccount._id },
        { $set: { password, accountId: userId, updatedAt: new Date() } },
      );
    } else {
      await authDb.collection("account").insertOne({
        accountId: userId,
        providerId: "credential",
        userId,
        password,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }
  }

  const doctorUser = await authDb.collection("user").findOne({ email: "doctor@caresync.com" });
  if (!doctorUser) throw new Error("Demo doctor auth account was not created.");

  const nativeClient = new MongoClient(process.env.MONGODB_URI as string, {
    serverSelectionTimeoutMS: 15_000,
  });
  try {
    await nativeClient.connect();
    const db = nativeClient.db("caresync");
    const departments = db.collection("departments");
    let department = await departments.findOne({ isActive: true });
    if (!department) {
      const result = await departments.insertOne({
        name: "General Medicine",
        slug: "general-medicine",
        description: "General medical consultations.",
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      department = await departments.findOne({ _id: result.insertedId });
    }

    const doctorId = String(doctorUser.id ?? doctorUser._id);
    await db.collection("doctors").updateOne(
      { email: "doctor@caresync.com" },
      {
        $set: {
          firstName: "CareSync",
          lastName: "Demo Doctor",
          email: "doctor@caresync.com",
          licenseNumber: "DEMO-CARESYNC-DOCTOR",
          specialization: "General Medicine",
          department: department?._id,
          userId: doctorId,
          isActive: true,
          registrationStatus: "approved",
          verificationStatus: "verified",
          isVerified: true,
          consultationFee: 1500,
          consultationModes: ["online", "in_person"],
        },
        $setOnInsert: { createdAt: new Date(), updatedAt: new Date() },
      },
      { upsert: true },
    );

    await db.collection("doctors").updateMany(
      { demoDataKey: { $exists: true } },
      { $set: { isActive: true, registrationStatus: "approved", verificationStatus: "verified", isVerified: true } },
    );
  } finally {
    await nativeClient.close();
  }
};
