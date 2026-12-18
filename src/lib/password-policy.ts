import { APIError, createAuthMiddleware } from "better-auth/api";
import type { BetterAuthPlugin } from "better-auth";

const passwordFieldByPath: Record<string, string> = {
  "/sign-up/email": "password",
  "/admin/create-user": "password",
  "/change-password": "newPassword",
  "/reset-password": "newPassword",
  "/admin/set-user-password": "newPassword",
};

export const satisfiesPasswordPolicy = (password: string): boolean =>
  password.length >= 6 && /[a-z]/.test(password) && /[A-Z]/.test(password);

export const passwordPolicyPlugin: BetterAuthPlugin = {
  id: "password-policy",
  hooks: {
    before: [
      {
        matcher: ({ path }) =>
          typeof path === "string" && Object.hasOwn(passwordFieldByPath, path),
        handler: createAuthMiddleware(async (context) => {
          const field = passwordFieldByPath[context.path ?? ""];
          if (!field) return;

          const password = context.body?.[field];

          if (
            typeof password === "string" &&
            !satisfiesPasswordPolicy(password)
          ) {
            throw APIError.from("BAD_REQUEST", {
              code: "PASSWORD_POLICY_VIOLATION",
              message:
                "Password must be at least 6 characters and contain uppercase and lowercase letters",
            });
          }
        }),
      },
    ],
  },
};
