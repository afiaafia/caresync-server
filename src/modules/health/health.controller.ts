import type { Request, Response } from "express";

import { env } from "../../config/env.js";

export const getHealth = (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: "CareSync API is healthy",
    data: {
      status: "ok",
      environment: env.NODE_ENV,
      timestamp: new Date().toISOString(),
    },
  });
};
