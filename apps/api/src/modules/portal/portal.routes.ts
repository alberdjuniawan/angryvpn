import type { PrismaClient } from "@prisma/client";
import { Router } from "express";
import type { MarzbanGatewayPort } from "../../integrations/marzban.client";
import { asyncHandler } from "../../lib/asyncHandler";
import type { CacheService } from "../../lib/redis";
import { authenticateJwt, type AuthenticatedRequest, requireRoles } from "../../middleware/auth";
import { createRateLimiter } from "../../middleware/rateLimiter";
import { validateBody } from "../../middleware/validate";
import { setRefreshCookie } from "../auth/auth.service";
import { addonOrderSchema, orderCreateSchema, paymentProofSchema, trialSchema } from "./portal.schema";
import {
  activateResellerAccount,
  claimTrial,
  createAddonQuotaOrder,
  createPlanOrder,
  getPortalOverview,
  getResellerEarnings,
  submitPaymentProof,
} from "./portal.service";

export function createPortalRouter(deps: {
  prisma: PrismaClient;
  cache: CacheService;
  marzban: MarzbanGatewayPort;
}): Router {
  const router = Router();
  const { prisma, cache, marzban } = deps;

  const trialLimiter = createRateLimiter({
    cache,
    prefix: "trial",
    maxRequests: 5,
    windowSeconds: 300,
  });

  const authLimiter = createRateLimiter({
    cache,
    prefix: "auth",
    maxRequests: 10,
    windowSeconds: 300,
  });

  const requireCustomer = authenticateJwt(prisma);
  const requireMemberRole = requireRoles("USER", "RESELLER", "ADMIN");

  router.post(
    "/trials",
    trialLimiter,
    validateBody(trialSchema),
    asyncHandler(async (req, res) => {
      const { session, body } = await claimTrial({ prisma, cache, marzban }, req.body);
      setRefreshCookie(res, session.refresh_token);
      return res.json(body);
    }),
  );

  router.post(
    "/orders",
    authLimiter,
    validateBody(orderCreateSchema),
    asyncHandler(async (req, res) => {
      const { session, body } = await createPlanOrder(prisma, req.body);
      setRefreshCookie(res, session.refresh_token);
      return res.json(body);
    }),
  );

  router.post(
    "/orders/addon",
    requireCustomer,
    requireMemberRole,
    validateBody(addonOrderSchema),
    asyncHandler<AuthenticatedRequest>(async (req, res) => {
      const order = await createAddonQuotaOrder(prisma, req.customer!, req.body.payment_method);
      return res.json(order);
    }),
  );

  router.post(
    "/orders/:orderCode/proof",
    requireCustomer,
    requireMemberRole,
    validateBody(paymentProofSchema),
    asyncHandler<AuthenticatedRequest>(async (req, res) => {
      const order = await submitPaymentProof(
        prisma,
        req.customer!.id,
        String(req.params.orderCode),
        req.body.payment_reference,
      );
      return res.json(order);
    }),
  );

  router.get(
    "/portal/me",
    requireCustomer,
    requireMemberRole,
    asyncHandler<AuthenticatedRequest>(async (req, res) => {
      const overview = await getPortalOverview({ prisma, marzban }, req.customer!);
      return res.json(overview);
    }),
  );

  router.post(
    "/portal/reseller/activate",
    requireCustomer,
    requireMemberRole,
    asyncHandler<AuthenticatedRequest>(async (req, res) => {
      const { session, body } = await activateResellerAccount(prisma, req.customer!);
      setRefreshCookie(res, session.refresh_token);
      return res.json(body);
    }),
  );

  router.get(
    "/portal/reseller/stats",
    requireCustomer,
    requireRoles("RESELLER", "ADMIN"),
    asyncHandler<AuthenticatedRequest>(async (req, res) => {
      const stats = await getResellerEarnings(prisma, req.customer!.resellerCode);
      return res.json(stats);
    }),
  );

  return router;
}
