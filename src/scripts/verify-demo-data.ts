import "dotenv/config";

import { MongoClient } from "mongodb";

import { auditDemoDatabase } from "./demo-integrity.js";
import { resolveCareSyncMongoTarget } from "./demo-seed-config.js";

const verify = async (): Promise<void> => {
  const { uri, databaseName } = resolveCareSyncMongoTarget(
    process.env.MONGODB_URI,
  );
  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 15_000,
    connectTimeoutMS: 15_000,
  });
  try {
    await client.connect();
    const report = await auditDemoDatabase(client.db(databaseName));
    console.log(`Demo database integrity passed: ${JSON.stringify(report)}`);
  } finally {
    await client.close();
  }
};

void verify().catch((error: unknown) => {
  const message =
    error instanceof Error ? error.message : "An unknown error occurred.";
  console.error(`Demo data verification failed: ${message}`);
  process.exitCode = 1;
});
