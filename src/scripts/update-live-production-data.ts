import "dotenv/config";

import { MongoClient } from "mongodb";
import { bmdcLicenseNumbers, demoDoctors } from "./demo-data.js";

const uri = process.env.MONGODB_URI;
if (!uri) throw new Error("MONGODB_URI is required.");

const client = new MongoClient(uri);

async function main() {
  await client.connect();
  const db = client.db("caresync");
  const doctors = db.collection("doctors");

  for (const seed of demoDoctors) {
    await doctors.updateOne(
      { demoDataKey: seed.key },
      {
        $set: {
          professionalTitle: seed.professionalTitle,
          qualifications: seed.qualifications,
          clinicAffiliation: seed.clinicAffiliation,
          bio: seed.bio,
          email: seed.email,
          phone: seed.phone,
          licenseNumber: bmdcLicenseNumbers[seed.key],
          registrationStatus: "approved",
          verificationStatus: "verified",
          isVerified: true,
          isActive: true,
          isAvailable: true,
        },
      },
    );
  }
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await client.close();
  });
