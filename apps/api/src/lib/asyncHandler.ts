import type { NextFunction, Request, RequestHandler, Response } from "express";

type AsyncRouteFn<Req extends Request = Request> = (
  req: Req,
  res: Response,
  next: NextFunction,
) => Promise<unknown>;

/**
 * Wraps async Express handlers so rejected promises always flow into errorHandler.
 */
export function asyncHandler<Req extends Request = Request>(fn: AsyncRouteFn<Req>): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req as Req, res, next)).catch(next);
  };
}
