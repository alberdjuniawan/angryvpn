import type { PrismaClient } from "@prisma/client";
import { Router } from "express";
import { asyncHandler } from "../../lib/asyncHandler";
import { unauthorized } from "../../lib/errors";
import type { CacheService } from "../../lib/redis";
import { normalizeHandle, verifyPassword } from "../../lib/security";
import { authenticateJwt, type AuthenticatedRequest, requireRoles } from "../../middleware/auth";
import { createRateLimiter } from "../../middleware/rateLimiter";
import { validateBody } from "../../middleware/validate";
import { loginSchema, refreshBodySchema } from "./auth.schema";
import {
  clearRefreshCookie,
  issueSessionTokens,
  REFRESH_COOKIE_NAME,
  revokeSessionRefreshToken,
  rotateSessionRefreshToken,
  setRefreshCookie,
} from "./auth.service";

export function createAuthRouter(deps: { prisma: PrismaClient; cache: CacheService }): Router {
  const router = Router();
  const { prisma, cache } = deps;
  const authRateLimiter = createRateLimiter({
    cache,
    prefix: "auth",
    maxRequests: 10,
    windowSeconds: 300,
  });

  router.post(
    "/login",
    authRateLimiter,
    validateBody(loginSchema),
    asyncHandler(async (req, res) => {
      const handle = normalizeHandle(req.body.handle);
      const customer = await prisma.customerAccount.findUnique({ where: { handle } });
      if (!customer || !(await verifyPassword(req.body.password, customer.passwordHash))) {
        throw unauthorized("Handle atau password salah");
      }

      const session = await issueSessionTokens(prisma, customer);
      setRefreshCookie(res, session.refresh_token);
      return res.json(session);
    }),
  );

  router.post(
    "/refresh",
    authRateLimiter,
    validateBody(refreshBodySchema),
    asyncHandler(async (req, res) => {
      const cookieToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
      const rawRefresh = req.body.refresh_token || cookieToken;
      if (!rawRefresh) {
        throw unauthorized("Refresh token diperlukan");
      }

      const rotated = await rotateSessionRefreshToken(prisma, rawRefresh);
      setRefreshCookie(res, rotated.refresh_token);
      return res.json(rotated);
    }),
  );

  router.post(
    "/logout",
    validateBody(refreshBodySchema),
    asyncHandler(async (req, res) => {
      const cookieToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
      await revokeSessionRefreshToken(prisma, req.body.refresh_token || cookieToken);
      clearRefreshCookie(res);
      return res.json({ ok: true });
    }),
  );

  router.get(
    "/me",
    authenticateJwt(prisma),
    requireRoles("USER", "RESELLER", "ADMIN"),
    asyncHandler<AuthenticatedRequest>(async (req, res) => {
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
    }),
  );

  return router;
}
