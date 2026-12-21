export interface CareSyncMongoTarget {
  uri: string;
  databaseName: "caresync";
}

export const resolveCareSyncMongoTarget = (
  uri: string | undefined,
): CareSyncMongoTarget => {
  if (!uri?.trim()) {
    throw new Error(
      "MONGODB_URI is required; the CareSync demo seeder will not use TEST_MONGODB_URI or another fallback.",
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(uri);
  } catch {
    throw new Error("MONGODB_URI must be a valid MongoDB URI.");
  }

  if (
    !["mongodb:", "mongodb+srv:"].includes(parsed.protocol) ||
    !parsed.hostname
  ) {
    throw new Error("MONGODB_URI must use mongodb:// or mongodb+srv://.");
  }

  return { uri, databaseName: "caresync" };
};
