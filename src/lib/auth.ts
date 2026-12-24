import { betterAuth } from "better-auth";
import { bearer } from "better-auth/plugins";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { toNodeHandler } from "better-auth/node";
import { MongoClient, ObjectId, UUID } from "mongodb";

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
    account: {
      accountLinking: {
        enabled: true,
        trustedProviders: ["google", "email-password"],
        allowDifferentEmails: true,
        requireLocalEmailVerified: false,
        disableImplicitLinking: false,
        updateUserInfoOnLink: true,
      },
    },
    user: { changeEmail: { enabled: true } },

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
              overrideUserInfoOnSignIn: true,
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

const bearerTokenFromHeaders = (headers: Headers): string | null => {
  const authorization = headers.get("authorization");
  if (!authorization?.toLowerCase().startsWith("bearer ")) return null;
  return authorization.slice(7).trim() || null;
};

const sessionCookieToken = (headers: Headers): string[] => {
  const cookie = headers.get("cookie");
  if (!cookie) return [];
  return cookie
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part.includes("="))
    .filter((part) => {
      const name = part.slice(0, part.indexOf("="));
      return name === "__Secure-better-auth.session_token" ||
        name === "better-auth.session_token";
    })
    .map((part) => decodeURIComponent(part.slice(part.indexOf("=") + 1)));
};

export const getAuthSession = async (headers: Headers) => {
  const betterAuthSession = await getAuth().api.getSession({ headers });
  if (betterAuthSession) return betterAuthSession;

  const bearerToken = bearerTokenFromHeaders(headers);
  const candidates = [...new Set([
    ...(bearerToken ? [bearerToken, decodeURIComponent(bearerToken)] : []),
    ...sessionCookieToken(headers),
  ])].filter(Boolean);
  if (!candidates.length) return null;

  const rawTokens = [...new Set(candidates.flatMap((candidate) => [
    candidate,
    candidate.split(".")[0],
  ]))];
  const session = await authDatabase.collection("session").findOne({
    $or: [
      { token: { $in: candidates } },
      { token: { $in: rawTokens } },
    ],
  });
  if (!session || (session.expiresAt instanceof Date && session.expiresAt <= new Date())) return null;

  const userId = String(session.userId);
  const userFilter = {
    $or: [
      { id: userId },
      { _id: userId },
      ...(ObjectId.isValid(userId) ? [{ _id: new ObjectId(userId) }] : []),
      ...(UUID.isValid(userId) ? [{ _id: new UUID(userId) }] : []),
    ],
  };
  const user = await authDatabase.collection("user").findOne(userFilter as never);
  if (!user) return null;

  return {
    session: {
      id: String(session.id ?? session._id),
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      expiresAt: session.expiresAt,
      token: String(session.token),
      ipAddress: session.ipAddress ?? null,
      userAgent: session.userAgent ?? null,
      userId,
    },
    user: {
      id: userId,
      name: String(user.name ?? ""),
      email: String(user.email ?? ""),
      emailVerified: Boolean(user.emailVerified),
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      image: typeof user.image === "string" ? user.image : null,
      role: user.role,
    },
  };
};

export const getAuthHandler = (): ReturnType<typeof toNodeHandler> => {
  if (!authHandler) {
    const nodeHandler = toNodeHandler(getAuth());
    authHandler = ((req, res) => {
      const isGoogleCallback =
        req.url?.includes("/api/auth/callback/google") === true;
      if (!isGoogleCallback) return nodeHandler(req, res);

      const originalEnd = res.end.bind(res);
      res.end = ((...args: Parameters<typeof res.end>) => {
        const tokenHeader = res.getHeader("set-auth-token");
        const locationHeader = res.getHeader("location");
        const token = typeof tokenHeader === "string" ? tokenHeader : "";
        const location = typeof locationHeader === "string" ? locationHeader : "";

        if (token && location) {
          try {
            const redirectUrl = new URL(location);
            const allowedRedirectOrigins = new Set([
              env.CLIENT_URL,
              "https://caresync-client.vercel.app",
            ]);
            if (allowedRedirectOrigins.has(redirectUrl.origin)) {
              const sessionToken =
                decodeURIComponent(token).split(".")[0] ?? "";
              redirectUrl.searchParams.set(
                "token",
                sessionToken,
              );
              res.setHeader("location", redirectUrl.toString());
            }
          } catch {
            // Leave non-URL redirect targets unchanged.
          }
        }
        return originalEnd(...args);
      }) as typeof res.end;
      return nodeHandler(req, res);
    }) as ReturnType<typeof toNodeHandler>;
  }
  return authHandler;
};
