import assert from "node:assert/strict";
import test from "node:test";

test("Gemini configuration accepts bare model IDs and defaults to a supported model", async () => {
  const { envSchema } = await import("../src/config/env.js");
  const required = {
    NODE_ENV: "test",
    MONGODB_URI: "mongodb://127.0.0.1:27017/caresync-test",
    BETTER_AUTH_SECRET: "caresync-ai-config-test-secret-32-characters",
    BETTER_AUTH_URL: "http://localhost:5000",
  };

  assert.equal(
    envSchema.parse({
      ...required,
      GEMINI_MODEL: "gemini-3.5-flash-lite",
    }).GEMINI_MODEL,
    "gemini-3.5-flash-lite",
  );
  assert.equal(envSchema.parse(required).GEMINI_MODEL, "gemini-3.5-flash-lite");
  assert.equal(
    envSchema.safeParse({
      ...required,
      GEMINI_MODEL: "Gemini API Key 2",
    }).success,
    false,
  );
});
