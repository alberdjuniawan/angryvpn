import type { PrismaClient } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { unauthorized } from "../lib/errors";
import type { CacheService } from "../lib/redis";
import { normalizeHandle, verifyPassword } from "../lib/security";
import { authenticateJwt, type AuthenticatedRequest, requireRoles } from "../middleware/auth";
import { createRateLimiter } from "../middleware/rateLimiter";
import {
  clearRefreshCookie,
  issueSessionTokens,
  REFRESH_COOKIE_NAME,
  revokeSessionRefreshToken,
  rotateSessionRefreshToken,
  setRefreshCookie,
} from "../services/authTokens";

const loginSchema = z.object({
  handle: z.string().trim().min(3).max(120),
  password: z.string().min(1).max(72),
});

const refreshBodySchema = z.object({
  refresh_token: z.string().min(1).optional(),
});

export function createAuthRouter(deps: { prisma: PrismaClient; cache: CacheService }): Router {
  const router = Router();
  const { prisma, cache } = deps;
  const authRateLimiter = createRateLimiter({
    cache,
    prefix: "auth",
    maxRequests: 10,
    windowSeconds: 300,
  });

  router.post("/login", authRateLimiter, async (req, res, next) => {
    try {
      const payload = loginSchema.parse(req.body);
      const handle = normalizeHandle(payload.handle);
      const customer = await prisma.customerAccount.findUnique({ where: { handle } });
      if (!customer || !(await verifyPassword(payload.password, customer.passwordHash))) {
        throw unauthorized("Handle atau password salah");
      }

      const session = await issueSessionTokens(prisma, customer);
      setRefreshCookie(res, session.refresh_token);
      return res.json(session);
    } catch (err) {
      return next(err);
    }
  });

  router.post("/refresh", authRateLimiter, async (req, res, next) => {
    try {
      const body = refreshBodySchema.parse(req.body ?? {});
      const cookieToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
      const rawRefresh = body.refresh_token || cookieToken;
      if (!rawRefresh) {
        throw unauthorized("Refresh token diperlukan");
      }

      const rotated = await rotateSessionRefreshToken(prisma, rawRefresh);
      setRefreshCookie(res, rotated.refresh_token);
      return res.json(rotated);
    } catch (err) {
      return next(err);
    }
  });

  router.post("/logout", async (req, res, next) => {
    try {
      const body = refreshBodySchema.parse(req.body ?? {});
      const cookieToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
      await revokeSessionRefreshToken(prisma, body.refresh_token || cookieToken);
      clearRefreshCookie(res);
      return res.json({ ok: true });
    } catch (err) {
      return next(err);
    }
  });

  router.get(
    "/me",
    authenticateJwt(prisma),
    requireRoles("USER", "RESELLER", "ADMIN"),
    async (req: AuthenticatedRequest, res) => {
      const c = req.customer!;
      res.json({
        id: c.id,
        handle: c.handle,
        display_name: c.displayName,
        role: c.role,
        is_reseller: c.isReseller,
        reseller_code: c.isReseller ? c.resellerCode : null,
        created_at: c.createdAt.toISOString(),
      });
    },
  );

  return router;
}
