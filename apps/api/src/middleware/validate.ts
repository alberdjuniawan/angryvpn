import type { NextFunction, Request, Response } from "express";
import type { ZodTypeAny } from "zod";

/**
 * Validates and replaces req.body with parsed Zod output.
 */
export function validateBody<T extends ZodTypeAny>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return next(parsed.error);
    }
    req.body = parsed.data;
    return next();
  };
}

/**
 * Validates and normalizes req.query using a Zod schema.
 */
export function validateQuery<T extends ZodTypeAny>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.query ?? {});
    if (!parsed.success) {
      return next(parsed.error);
    }
    req.query = parsed.data as Request["query"];
    return next();
  };
}
