import { betterAuth } from "better-auth";
import { bearer } from "better-auth/plugins";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { toNodeHandler } from "better-auth/node";
import { MongoClient } from "mongodb";

import { env } from "../config/env.js";
import { authRolePlugin } from "./auth-roles.js";
import { authSessionOptions } from "./auth-security.js";
import { passwordPolicyPlugin } from "./password-policy.js";

export { AUTH_ROLES } from "./auth-roles.js";

const isProduction = env.NODE_ENV === "production";

export const authMongoClient = new MongoClient(env.MONGODB_URI);

export const connectAuthDatabase = async (): Promise<void> => {
  await authMongoClient.connect();
};

const authDatabase = authMongoClient.db("caresync");

const createAuth = () =>
  betterAuth({
    appName: "CareSync",
    account: { accountLinking: { enabled: true, trustedProviders: ["google"], allowDifferentEmails: true } },

    baseURL: env.BETTER_AUTH_URL,

    secret: env.BETTER_AUTH_SECRET,

    database: mongodbAdapter(authDatabase),

    trustedOrigins: [
      env.CLIENT_URL,
      "https://caresync-client.vercel.app",
      "http://localhost:3000",
    ].filter((origin, index, origins) => Boolean(origin) && origins.indexOf(origin) === index),

    ...(env.BETTER_AUTH_GOOGLE_ID && env.BETTER_AUTH_GOOGLE_SECRET
      ? {
          socialProviders: {
            google: {
              clientId: env.BETTER_AUTH_GOOGLE_ID,
              clientSecret: env.BETTER_AUTH_GOOGLE_SECRET,
            },
          },
        }
      : {}),

    plugins: [bearer(), authRolePlugin, passwordPolicyPlugin],

    emailAndPassword: {
      enabled: true,
      minPasswordLength: 6,
    },

    ...authSessionOptions(isProduction),
  });

type AuthInstance = ReturnType<typeof createAuth>;

let authInstance: AuthInstance | undefined;
let authHandler: ReturnType<typeof toNodeHandler> | undefined;

export const getAuth = (): AuthInstance => {
  if (!authInstance) authInstance = createAuth();

  return authInstance;
};

export const getAuthSession = (headers: Headers) =>
  getAuth().api.getSession({ headers });

export const getAuthHandler = (): ReturnType<typeof toNodeHandler> => {
  authHandler ??= toNodeHandler(getAuth());
  return authHandler;
};
