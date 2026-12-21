import "dotenv/config";

import { z } from "zod";

const httpUrl = z
  .url()
  .refine(
    (value) => ["http:", "https:"].includes(new URL(value).protocol),
    "must be an HTTP or HTTPS URL",
  );
const httpOrigin = httpUrl.transform((value) => new URL(value).origin);

const optionalSecret = z.preprocess(
  (value) => (typeof value === "string" && !value.trim() ? undefined : value),
  z.string().trim().min(1).optional(),
);

const mongoUrl = z.url().refine((value) => {
  const uri = new URL(value);
  return (
    ["mongodb:", "mongodb+srv:"].includes(uri.protocol) &&
    uri.hostname.length > 0
  );
}, "must be a valid MongoDB connection URI");

export const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),

  PORT: z.coerce.number().int().min(1).max(65535).default(5000),

  CLIENT_URL: httpOrigin.default("http://localhost:3000"),

  MONGODB_URI: mongoUrl,
  BETTER_AUTH_SECRET: z
    .string()
    .min(32, "BETTER_AUTH_SECRET must be at least 32 characters")
    .refine((value) => value.trim().length > 0, "BETTER_AUTH_SECRET is required"),

  BETTER_AUTH_URL: httpUrl.default("http://localhost:5000"),
  BETTER_AUTH_GOOGLE_ID: optionalSecret,
  BETTER_AUTH_GOOGLE_SECRET: optionalSecret,

  SSLCOMMERZ_STORE_ID: optionalSecret,
  SSLCOMMERZ_STORE_PASSWORD: optionalSecret,
  SSLCOMMERZ_SANDBOX: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  PAYMENT_CALLBACK_URL: httpUrl.optional(),

  GEMINI_API_KEY: optionalSecret,
  GEMINI_MODEL: z
    .string()
    .trim()
    .regex(
      /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/,
      "must be a Gemini model ID without a models/ prefix",
    )
    .default("gemini-3.5-flash-lite"),

  IMGBB_API_KEY: optionalSecret,
  UPLOAD_STORAGE_PATH: z.string().trim().min(1).default(".private-uploads"),
}).superRefine((config, context) => {
  if (
    Boolean(config.BETTER_AUTH_GOOGLE_ID) !==
    Boolean(config.BETTER_AUTH_GOOGLE_SECRET)
  ) {
    context.addIssue({
      code: "custom",
      path: ["BETTER_AUTH_GOOGLE_ID"],
      message: "BETTER_AUTH_GOOGLE_ID and BETTER_AUTH_GOOGLE_SECRET must be configured together",
    });
  }

  if (
    Boolean(config.SSLCOMMERZ_STORE_ID) !==
    Boolean(config.SSLCOMMERZ_STORE_PASSWORD)
  ) {
    context.addIssue({
      code: "custom",
      path: ["SSLCOMMERZ_STORE_ID"],
      message: "SSLCOMMERZ_STORE_ID and SSLCOMMERZ_STORE_PASSWORD must be configured together",
    });
  }

  if (config.NODE_ENV !== "production") return;

  const callbackUrls = [
    config.CLIENT_URL,
    config.BETTER_AUTH_URL,
    ...(config.PAYMENT_CALLBACK_URL ? [config.PAYMENT_CALLBACK_URL] : []),
  ];
  for (const value of callbackUrls) {
    if (new URL(value).protocol !== "https:") {
      context.addIssue({
        code: "custom",
        path: ["PAYMENT_CALLBACK_URL"],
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
