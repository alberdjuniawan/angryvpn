import type { NextFunction, Request, Response } from "express";
import { tooManyRequests } from "../lib/errors";
import type { CacheService } from "../lib/redis";
import { extractClientIp } from "./auth";

export function createRateLimiter(params: {
  cache: CacheService;
  prefix: string;
  maxRequests: number;
  windowSeconds: number;
}) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const ip = extractClientIp(req);
      const count = await params.cache.recordSlidingHit(
        `rl:${params.prefix}:${ip}`,
        params.windowSeconds,
      );
      if (count > params.maxRequests) {
        return next(
          tooManyRequests("Terlalu banyak permintaan dalam waktu singkat. Coba lagi beberapa menit lagi."),
        );
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}
