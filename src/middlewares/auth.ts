import { fromNodeHeaders } from "better-auth/node";
import type { Request, RequestHandler } from "express";

import { getAuthSession } from "../lib/auth.js";
import { isAuthRole, type AuthRole } from "../lib/auth-roles.js";
import { AppError } from "../lib/errors.js";

type AuthSession = NonNullable<Awaited<ReturnType<typeof getAuthSession>>>;

declare global {
  namespace Express {
    interface Request {
      authSession?: AuthSession;
    }
  }
}

const loadSession = async (req: Request): Promise<AuthSession | null> =>
  getAuthSession(fromNodeHeaders(req.headers));

export const requireAuth: RequestHandler = async (req, _res, next) => {
  try {
    const session = await loadSession(req);

    if (!session) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    req.authSession = session;
    next();
  } catch (error) {
    next(error);
  }
};

export const requireRole =
  (...allowedRoles: AuthRole[]): RequestHandler =>
  async (req, _res, next) => {
    try {
      const session = await loadSession(req);

      if (!session) {
        next(new AppError(401, "Authentication required"));
        return;
      }

      req.authSession = session;

      if (!isAuthRole(session.user.role) || !allowedRoles.includes(session.user.role)) {
        next(new AppError(403, "Insufficient permissions"));
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
