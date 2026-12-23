import type { CustomerAccount, PrismaClient } from "@prisma/client";
import { resolvePlan, TIER_META, type TierCode } from "../../config/catalog";
import { env } from "../../config/env";
import { MarzbanError, type MarzbanGatewayPort } from "../../integrations/marzban.client";
import { getPlatformConfig } from "../../jobs/automation.job";
import { badRequest, conflict, notFound, serviceUnavailable, unauthorized } from "../../lib/errors";
import type { CacheService } from "../../lib/redis";
import {
  generateMarzbanUsername,
  generateOrderCode,
  generateResellerCode,
  generateSubToken,
  hashPassword,
  normalizeHandle,
  verifyPassword,
} from "../../lib/security";
import { serializeOrder, serializeSubscription } from "../../lib/serializers";
import { issueSessionTokens } from "../auth/auth.service";
import type { OrderCreateInput, TrialInput } from "./portal.schema";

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

export async function claimTrial(
  deps: { prisma: PrismaClient; cache: CacheService; marzban: MarzbanGatewayPort },
  payload: TrialInput,
) {
  const { prisma, cache, marzban } = deps;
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
  return {
    session,
    body: {
      ...session,
      subscription: serializeSubscription(sub),
    },
  };
}

export async function createPlanOrder(prisma: PrismaClient, payload: OrderCreateInput) {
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
  return {
    session,
    body: {
      ...session,
      order: serializeOrder(order),
    },
  };
}

export async function createAddonQuotaOrder(
  prisma: PrismaClient,
  customer: CustomerAccount,
  paymentMethod: "qris_umkm" | "bank_transfer",
) {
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
  const order = await prisma.order.create({
    data: {
      orderCode: generateOrderCode(),
      customerId: customer.id,
      subscriptionId: activeSub.id,
      tier: "addon",
      durationMonths: 0,
      deviceCount: activeSub.maxDevices,
      amountIdr: TIER_META[tierKey].addon_50gb_idr,
      paymentMethod,
      resellerCommissionIdr: 0,
      status: "pending_payment",
    },
  });

  return serializeOrder(order);
}

export async function submitPaymentProof(
  prisma: PrismaClient,
  customerId: string,
  orderCode: string,
  paymentReference: string,
) {
  const order = await prisma.order.findFirst({
    where: { orderCode, customerId },
  });
  if (!order) throw notFound("Order tidak ditemukan");
  if (order.status === "paid" || order.status === "cancelled") {
    throw badRequest(`Order berstatus ${order.status}`);
  }

  const updated = await prisma.order.update({
    where: { id: order.id },
    data: {
      paymentReference,
      status: "awaiting_verification",
    },
  });
  return serializeOrder(updated);
}

export async function getPortalOverview(
  deps: { prisma: PrismaClient; marzban: MarzbanGatewayPort },
  customer: CustomerAccount,
) {
  const { prisma, marzban } = deps;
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

  return {
    customer_id: customer.id,
    display_name: customer.displayName,
    handle: customer.handle,
    role: customer.role,
    reseller_code: customer.isReseller ? customer.resellerCode : null,
    subscriptions: refreshedSubs.map(serializeSubscription),
    orders: orders.map(serializeOrder),
  };
}

export async function activateResellerAccount(prisma: PrismaClient, current: CustomerAccount) {
  let customer = current;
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

  return {
    session,
    body: {
      reseller_code: customer.resellerCode,
      paid_referral_count: paidOrders.length,
      total_commission_idr: paidOrders.reduce((acc, o) => acc + o.resellerCommissionIdr, 0),
      role: customer.role,
      access_token: session.access_token,
      refresh_token: session.refresh_token,
    },
  };
}

export async function getResellerEarnings(prisma: PrismaClient, resellerCode: string | null) {
  if (!resellerCode) {
    return {
      reseller_code: null,
      paid_referral_count: 0,
      total_commission_idr: 0,
    };
  }
  const paidOrders = await prisma.order.findMany({
    where: { resellerCode, status: "paid" },
  });
  return {
    reseller_code: resellerCode,
    paid_referral_count: paidOrders.length,
    total_commission_idr: paidOrders.reduce((acc, o) => acc + o.resellerCommissionIdr, 0),
  };
}
