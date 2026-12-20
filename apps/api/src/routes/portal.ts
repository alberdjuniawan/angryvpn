import type { PrismaClient } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { resolvePlan, TIER_META, type TierCode } from "../catalog";
import { env } from "../config/env";
import { badRequest, conflict, notFound, serviceUnavailable, unauthorized } from "../lib/errors";
import type { CacheService } from "../lib/redis";
import {
  generateMarzbanUsername,
  generateOrderCode,
  generateResellerCode,
  generateSubToken,
  hashPassword,
  normalizeHandle,
  verifyPassword,
} from "../lib/security";
import { authenticateJwt, type AuthenticatedRequest, requireRoles } from "../middleware/auth";
import { createRateLimiter } from "../middleware/rateLimiter";
import { issueSessionTokens, setRefreshCookie } from "../services/authTokens";
import { MarzbanError, type MarzbanGatewayPort } from "../services/marzban";
import { getPlatformConfig } from "../services/automation";
import { serializeOrder, serializeSubscription } from "../services/serializers";

const trialSchema = z.object({
  display_name: z.string().trim().min(2).max(60),
  handle: z.string().trim().min(5).max(120),
  password: z.string().min(8).max(72),
  referral_code: z.string().trim().max(32).optional().nullable(),
});

const orderCreateSchema = z.object({
  display_name: z.string().trim().min(2).max(60),
  handle: z.string().trim().min(5).max(120),
  password: z.string().min(8).max(72),
  tier: z.enum(["basic", "reguler"]),
  duration_months: z.union([z.literal(1), z.literal(3), z.literal(6), z.literal(12)]),
  device_count: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  payment_method: z.enum(["qris_umkm", "bank_transfer"]).default("qris_umkm"),
  referral_code: z.string().trim().max(32).optional().nullable(),
});

const paymentProofSchema = z.object({
  payment_reference: z.string().trim().min(3).max(120),
});

const addonOrderSchema = z.object({
  payment_method: z.enum(["qris_umkm", "bank_transfer"]).default("qris_umkm"),
});

async function validateReferralCode(
  prisma: PrismaClient,
  rawCode: string | null | undefined,
  customerId?: string,
): Promise<string | null> {
  if (!rawCode || !rawCode.trim()) return null;
  const normalized = rawCode.trim().toUpperCase();
  const owner = await prisma.customerAccount.findUnique({ where: { resellerCode: normalized } });
  if (!owner || !owner.isReseller) {
    throw badRequest("Kode reseller tidak valid");
  }
  if (customerId && owner.id === customerId) {
    throw badRequest("Tidak bisa memakai kode reseller milik sendiri");
  }
  return normalized;
}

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

  router.post("/trials", trialLimiter, async (req, res, next) => {
    try {
      const payload = trialSchema.parse(req.body);
      const cfg = await getPlatformConfig(prisma, cache);
      if (cfg.maintenanceMode) {
        throw serviceUnavailable("Pendaftaran uji coba sementara dinonaktifkan untuk pemeliharaan.");
      }

      const handle = normalizeHandle(payload.handle);
      const existing = await prisma.customerAccount.findUnique({ where: { handle } });
      if (existing) {
        if (!(await verifyPassword(payload.password, existing.passwordHash))) {
          throw unauthorized("Handle sudah terdaftar dengan password lain. Login di Portal Akun.");
        }
        throw conflict("Akun ini sudah pernah mengklaim uji coba gratis atau memiliki akun aktif.");
      }

      const refCode = await validateReferralCode(prisma, payload.referral_code);
      const customer = await prisma.customerAccount.create({
        data: {
          handle,
          displayName: payload.display_name,
          passwordHash: await hashPassword(payload.password),
          referredByCode: refCode,
          role: "USER",
        },
      });

      const marzUsername = generateMarzbanUsername("trial");
      const trialQuotaGb = cfg.trialQuotaGb || env.trialQuotaGb;
      const trialDays = cfg.trialDurationDays || env.trialDurationDays;
      const expiresAt = new Date(Date.now() + trialDays * 86400 * 1000);

      let marzUser;
      try {
        marzUser = await marzban.provisionUser({
          username: marzUsername,
          quotaGb: trialQuotaGb,
          expiresAt,
          dataLimitResetStrategy: "no_reset",
        });
      } catch (err) {
        await prisma.customerAccount.delete({ where: { id: customer.id } }).catch(() => undefined);
        const detail = err instanceof MarzbanError ? err.message : String(err);
        throw serviceUnavailable(`Panel Marzban belum merespons (${detail}). Pastikan service Marzban aktif.`);
      }

      const sub = await prisma.vpnSubscription.create({
        data: {
          customerId: customer.id,
          marzbanUsername: marzUser.username,
          subToken: generateSubToken(),
          planCode: "trial",
          maxDevices: 1,
          monthlyQuotaGb: trialQuotaGb,
          totalQuotaBytes: BigInt(marzUser.dataLimit || trialQuotaGb * 1024 * 1024 * 1024),
          usedBytes: BigInt(marzUser.usedTraffic),
          status: marzUser.status,
          marzbanSubUrl: marzUser.subscriptionUrl,
          rawLinks: marzUser.links,
          expiresAt,
        },
      });

      const session = await issueSessionTokens(prisma, customer);
      setRefreshCookie(res, session.refresh_token);
      return res.json({
        ...session,
        subscription: serializeSubscription(sub),
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post("/orders", authLimiter, async (req, res, next) => {
    try {
      const payload = orderCreateSchema.parse(req.body);
      const plan = resolvePlan(payload.tier, payload.duration_months, payload.device_count);
      const handle = normalizeHandle(payload.handle);

      let customer = await prisma.customerAccount.findUnique({ where: { handle } });
      if (customer) {
        if (!(await verifyPassword(payload.password, customer.passwordHash))) {
          throw unauthorized("Handle sudah terdaftar; password tidak cocok.");
        }
      } else {
        customer = await prisma.customerAccount.create({
          data: {
            handle,
            displayName: payload.display_name,
            passwordHash: await hashPassword(payload.password),
            role: "USER",
          },
        });
      }

      const refCode = await validateReferralCode(
        prisma,
        payload.referral_code || customer.referredByCode,
        customer.id,
      );

      const order = await prisma.order.create({
        data: {
          orderCode: generateOrderCode(),
          customerId: customer.id,
          tier: plan.tier,
          durationMonths: plan.duration_months,
          deviceCount: plan.device_count,
          amountIdr: plan.price_idr,
          paymentMethod: payload.payment_method,
          resellerCode: refCode,
          resellerCommissionIdr: 0,
          status: "pending_payment",
        },
      });

      const session = await issueSessionTokens(prisma, customer);
      setRefreshCookie(res, session.refresh_token);
      return res.json({
        ...session,
        order: serializeOrder(order),
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post("/orders/addon", requireCustomer, requireMemberRole, async (req: AuthenticatedRequest, res, next) => {
    try {
      const payload = addonOrderSchema.parse(req.body);
      const customer = req.customer!;
      const activeSub = await prisma.vpnSubscription.findFirst({
        where: {
          customerId: customer.id,
          planCode: { in: ["basic", "reguler"] },
        },
        orderBy: { expiresAt: "desc" },
      });

      if (!activeSub) {
        throw badRequest("Add-on +50 GB hanya tersedia untuk pelanggan paket Basic atau Reguler.");
      }

      const tierKey = activeSub.planCode as TierCode;
      const addonPrice = TIER_META[tierKey].addon_50gb_idr;
      const order = await prisma.order.create({
        data: {
          orderCode: generateOrderCode(),
          customerId: customer.id,
          subscriptionId: activeSub.id,
          tier: "addon",
          durationMonths: 0,
          deviceCount: activeSub.maxDevices,
          amountIdr: addonPrice,
          paymentMethod: payload.payment_method,
          resellerCommissionIdr: 0,
          status: "pending_payment",
        },
      });

      return res.json(serializeOrder(order));
    } catch (err) {
      return next(err);
    }
  });

  router.post("/orders/:orderCode/proof", requireCustomer, requireMemberRole, async (req: AuthenticatedRequest, res, next) => {
    try {
      const payload = paymentProofSchema.parse(req.body);
      const order = await prisma.order.findFirst({
        where: {
          orderCode: String(req.params.orderCode),
          customerId: req.customer!.id,
        },
      });
      if (!order) throw notFound("Order tidak ditemukan");
      if (order.status === "paid" || order.status === "cancelled") {
        throw badRequest(`Order berstatus ${order.status}`);
      }

      const updated = await prisma.order.update({
        where: { id: order.id },
        data: {
          paymentReference: payload.payment_reference,
          status: "awaiting_verification",
        },
      });
      return res.json(serializeOrder(updated));
    } catch (err) {
      return next(err);
    }
  });

  router.get("/portal/me", requireCustomer, requireMemberRole, async (req: AuthenticatedRequest, res, next) => {
    try {
      const customer = req.customer!;
      const subs = await prisma.vpnSubscription.findMany({
        where: { customerId: customer.id },
        orderBy: { createdAt: "desc" },
      });

      const refreshedSubs = await Promise.all(
        subs.map(async (sub) => {
          try {
            const fresh = await marzban.getUser(sub.marzbanUsername);
            return await prisma.vpnSubscription.update({
              where: { id: sub.id },
              data: {
                usedBytes: BigInt(fresh.usedTraffic),
                status: fresh.status,
                ...(fresh.dataLimit ? { totalQuotaBytes: BigInt(fresh.dataLimit) } : {}),
                ...(fresh.links.length > 0 ? { rawLinks: fresh.links } : {}),
                ...(fresh.subscriptionUrl ? { marzbanSubUrl: fresh.subscriptionUrl } : {}),
              },
            });
          } catch {
            return sub;
          }
        }),
      );

      const orders = await prisma.order.findMany({
        where: { customerId: customer.id },
        orderBy: { createdAt: "desc" },
      });

      return res.json({
        customer_id: customer.id,
        display_name: customer.displayName,
        handle: customer.handle,
        role: customer.role,
        reseller_code: customer.isReseller ? customer.resellerCode : null,
        subscriptions: refreshedSubs.map(serializeSubscription),
        orders: orders.map(serializeOrder),
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post("/portal/reseller/activate", requireCustomer, requireMemberRole, async (req: AuthenticatedRequest, res, next) => {
    try {
      let customer = req.customer!;
      if (!customer.isReseller || !customer.resellerCode) {
        customer = await prisma.customerAccount.update({
          where: { id: customer.id },
          data: {
            isReseller: true,
            resellerCode: generateResellerCode(customer.displayName),
            role: customer.role === "ADMIN" ? "ADMIN" : "RESELLER",
          },
        });
      }

      const paidOrders = await prisma.order.findMany({
        where: { resellerCode: customer.resellerCode!, status: "paid" },
      });

      const session = await issueSessionTokens(prisma, customer);
      setRefreshCookie(res, session.refresh_token);

      return res.json({
        reseller_code: customer.resellerCode,
        paid_referral_count: paidOrders.length,
        total_commission_idr: paidOrders.reduce((acc, o) => acc + o.resellerCommissionIdr, 0),
        role: customer.role,
        access_token: session.access_token,
        refresh_token: session.refresh_token,
      });
    } catch (err) {
      return next(err);
    }
  });

  router.get(
    "/portal/reseller/stats",
    requireCustomer,
    requireRoles("RESELLER", "ADMIN"),
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const customer = req.customer!;
        if (!customer.resellerCode) {
          return res.json({
            reseller_code: null,
            paid_referral_count: 0,
            total_commission_idr: 0,
          });
        }
        const paidOrders = await prisma.order.findMany({
          where: { resellerCode: customer.resellerCode, status: "paid" },
        });
        return res.json({
          reseller_code: customer.resellerCode,
          paid_referral_count: paidOrders.length,
          total_commission_idr: paidOrders.reduce((acc, o) => acc + o.resellerCommissionIdr, 0),
        });
      } catch (err) {
        return next(err);
      }
    },
  );

  return router;
}
