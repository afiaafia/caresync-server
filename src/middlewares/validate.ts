import type { RequestHandler } from "express";
import type { ZodType } from "zod";

type RequestSource = "body" | "params" | "query";

export const validate = (
  schema: ZodType,
  source: RequestSource = "body",
): RequestHandler => (req, res, next) => {
  const result = schema.safeParse(req[source]);

  if (!result.success) {
    next(result.error);
    return;
  }

  res.locals.validated = result.data;
  const sourceKey = `validated${source[0]!.toUpperCase()}${source.slice(1)}`;
  res.locals[sourceKey] = result.data;
  next();
};
