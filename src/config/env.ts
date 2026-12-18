import "dotenv/config";

import { z } from "zod";

const httpUrl = z
  .url()
  .refine(
    (value) => ["http:", "https:"].includes(new URL(value).protocol),
    "must be an HTTP or HTTPS URL",
  );

export const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),

  PORT: z.coerce.number().int().min(1).max(65535).default(5000),

  CLIENT_URL: httpUrl.default("http://localhost:3000"),

  MONGODB_URI: z
    .url()
    .refine((value) => {
      const uri = new URL(value);
      return (
        ["mongodb:", "mongodb+srv:"].includes(uri.protocol) &&
        uri.hostname.length > 0
      );
    }, "MONGODB_URI must be a valid MongoDB connection URI"),

  BETTER_AUTH_SECRET: z
    .string()
    .min(32, "BETTER_AUTH_SECRET must be at least 32 characters")
    .refine((value) => value.trim().length > 0, "BETTER_AUTH_SECRET is required"),

  BETTER_AUTH_URL: httpUrl.default("http://localhost:5000"),
}).superRefine((config, context) => {
  if (config.NODE_ENV !== "production") return;

  for (const key of ["CLIENT_URL", "BETTER_AUTH_URL"] as const) {
    if (new URL(config[key]).protocol !== "https:") {
      context.addIssue({
        code: "custom",
        path: [key],
        message: "must use HTTPS in production",
      });
    }
  }
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  const issues = result.error.issues
    .map(({ path, message }) => `${path.join(".")}: ${message}`)
    .join("\n");
  throw new Error(`Invalid environment configuration:\n${issues}`);
}

export const env = result.data;
