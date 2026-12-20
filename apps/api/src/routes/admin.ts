import type { PrismaClient, VpnSubscription } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { resolvePlan, type TierCode } from "../catalog";
import { badRequest, conflict, notFound, serviceUnavailable } from "../lib/errors";
import type { CacheService } from "../lib/redis";
import { generateMarzbanUsername, generateSubToken } from "../lib/security";
import { type AuthenticatedRequest, requireAdminAccess } from "../middleware/auth";
import {
  CONFIG_CACHE_KEY,
  defaultTcpProbe,
  getPlatformConfig,
  recordAudit,
  runAutomationCycle,
} from "../services/automation";
import { MarzbanError, type MarzbanGatewayPort } from "../services/marzban";
import {
  serializeAuditLog,
  serializeConfig,
  serializeNode,
  serializeOrder,
  serializeSnapshot,
  serializeSubscription,
} from "../services/serializers";
import { NODES_CACHE_KEY } from "./public";

const nodeCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3)
    .max(32)
    .regex(/^[a-z0-9-]+$/, "Node code must use lowercase letters, digits, or hyphens"),
  name: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(48),
  country: z.string().trim().min(2).max(48),
  role: z.enum(["entry", "exit"]),
  protocols: z.array(z.string().trim().min(1)).min(1).max(8),
  route_note: z.string().trim().min(4).max(200),
  baseline_rtt_ms: z.number().int().min(1).max(2000).default(50),
  is_active: z.boolean().default(true),
  is_commercial_allowed: z.boolean().default(true),
  host: z.string().trim().max(160).nullable().optional(),
  probe_port: z.number().int().min(1).max(65535).nullable().optional(),
  cpu_cores: z.number().int().min(1).max(128).nullable().optional(),
  ram_total_mb: z.number().int().min(128).max(1048576).nullable().optional(),
  disk_total_gb: z.number().int().min(5).max(100000).nullable().optional(),
  disk_used_gb: z.number().int().min(0).max(100000).nullable().optional(),
  uptime_label: z.string().trim().max(120).nullable().optional(),
});

const nodePatchSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  city: z.string().trim().min(2).max(48).optional(),
  country: z.string().trim().min(2).max(48).optional(),
  role: z.enum(["entry", "exit"]).optional(),
  protocols: z.array(z.string().trim().min(1)).min(1).max(8).optional(),
  route_note: z.string().trim().min(4).max(200).optional(),
  health: z.enum(["healthy", "degraded", "maintenance"]).optional(),
  probe_latency_ms: z.number().int().min(1).max(5000).nullable().optional(),
  is_active: z.boolean().optional(),
  is_commercial_allowed: z.boolean().optional(),
  host: z.string().trim().max(160).nullable().optional(),
  probe_port: z.number().int().min(1).max(65535).nullable().optional(),
  cpu_cores: z.number().int().min(1).max(128).nullable().optional(),
  cpu_load_pct: z.number().min(0).max(100).nullable().optional(),
  ram_total_mb: z.number().int().min(128).max(1048576).nullable().optional(),
  ram_used_mb: z.number().int().min(0).max(1048576).nullable().optional(),
  disk_total_gb: z.number().int().min(5).max(100000).nullable().optional(),
  disk_used_gb: z.number().int().min(0).max(100000).nullable().optional(),
  uptime_label: z.string().trim().max(120).nullable().optional(),
});

const rolePatchSchema = z.object({
  role: z.enum(["USER", "RESELLER", "ADMIN"]),
});

const configPatchSchema = z.object({
  trial_quota_gb: z.number().int().min(1).max(50).optional(),
  trial_duration_days: z.number().int().min(1).max(90).optional(),
  reseller_commission_pct: z.number().int().min(0).max(50).optional(),
  auto_expire_enabled: z.boolean().optional(),
  auto_probe_enabled: z.boolean().optional(),
  probe_interval_sec: z.number().int().min(30).max(3600).optional(),
  maintenance_mode: z.boolean().optional(),
  announcement_text: z.string().trim().max(240).optional(),
});

const subPatchSchema = z.object({
  status: z.enum(["active", "disabled", "expired"]).optional(),
  add_quota_gb: z.number().int().min(1).max(500).optional(),
  extend_days: z.number().int().min(1).max(365).optional(),
});

function getActor(req: AuthenticatedRequest): string {
  return req.customer?.handle || "operator-key";
}

export function createAdminRouter(deps: {
  prisma: PrismaClient;
  cache: CacheService;
  marzban: MarzbanGatewayPort;
}): Router {
  const router = Router();
  const { prisma, cache, marzban } = deps;

  router.use(requireAdminAccess(prisma));

  router.get("/overview", async (_req, res, next) => {
    try {
      const [orders, subscriptions, customers, nodes, snapshots, configRow, auditLogs, marzbanStats] =
        await Promise.all([
          prisma.order.findMany({ orderBy: { createdAt: "desc" } }),
          prisma.vpnSubscription.findMany({
            orderBy: { createdAt: "desc" },
            include: { customer: { select: { handle: true, displayName: true, role: true } } },
          }),
          prisma.customerAccount.findMany({
            orderBy: { createdAt: "desc" },
            include: {
              _count: { select: { orders: true, subscriptions: true } },
            },
          }),
          prisma.vpnNodeStatus.findMany({ orderBy: [{ role: "asc" }, { code: "asc" }] }),
          prisma.nodeMetricSnapshot.findMany({ orderBy: { recordedAt: "desc" }, take: 60 }),
          prisma.platformConfig.findUnique({ where: { id: "default" } }),
          prisma.adminAuditLog.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
          marzban.getSystemStats(),
        ]);

      const paidOrders = orders.filter((o) => o.status === "paid");
      const awaitingOrders = orders.filter((o) => o.status === "awaiting_verification");
      const pendingOrders = orders.filter((o) => o.status === "pending_payment");
      const cancelledOrders = orders.filter((o) => o.status === "cancelled");

      const totalRevenueIdr = paidOrders.reduce((acc, o) => acc + o.amountIdr, 0);
      const totalCommissionIdr = paidOrders.reduce((acc, o) => acc + o.resellerCommissionIdr, 0);
      const activeSubs = subscriptions.filter((s) => s.status === "active");
      const trialSubs = subscriptions.filter((s) => s.planCode === "trial");
      const expiredSubs = subscriptions.filter((s) => s.status === "expired" || s.status === "disabled");

      const totalQuotaBytes = subscriptions.reduce((acc, s) => acc + Number(s.totalQuotaBytes), 0);
      const totalUsedBytes = subscriptions.reduce((acc, s) => acc + Number(s.usedBytes), 0);

      // Revenue chart by day (last 7 days anchored to UTC date)
      const dayBuckets = new Map<string, { label: string; revenue_idr: number; order_count: number }>();
      for (let offset = 6; offset >= 0; offset -= 1) {
        const d = new Date(Date.now() - offset * 86400 * 1000);
        const key = d.toISOString().slice(0, 10);
        dayBuckets.set(key, {
          label: key.slice(5),
          revenue_idr: 0,
          order_count: 0,
        });
      }
      for (const ord of orders) {
        const key = ord.createdAt.toISOString().slice(0, 10);
        const bucket = dayBuckets.get(key);
        if (bucket) {
          bucket.order_count += 1;
          if (ord.status === "paid") {
            bucket.revenue_idr += ord.amountIdr;
          }
        }
      }

      // Plan distribution & quota chart
      const planMap = new Map<string, { plan: string; accounts: number; quota_gb: number; used_gb: number }>();
      for (const sub of subscriptions) {
        const current = planMap.get(sub.planCode) || {
          plan: sub.planCode,
          accounts: 0,
          quota_gb: 0,
          used_gb: 0,
        };
        current.accounts += 1;
        current.quota_gb += Number((Number(sub.totalQuotaBytes) / 1024 ** 3).toFixed(2));
        current.used_gb += Number((Number(sub.usedBytes) / 1024 ** 3).toFixed(2));
        planMap.set(sub.planCode, current);
      }

      const fallbackCfg = await getPlatformConfig(prisma);
      res.json({
        kpis: {
          total_revenue_idr: totalRevenueIdr,
          reseller_commissions_idr: totalCommissionIdr,
          paid_orders: paidOrders.length,
          awaiting_verification_orders: awaitingOrders.length,
          pending_orders: pendingOrders.length,
          cancelled_orders: cancelledOrders.length,
          total_customers: customers.length,
          active_subscriptions: activeSubs.length,
          trial_subscriptions: trialSubs.length,
          expired_subscriptions: expiredSubs.length,
          total_quota_bytes: totalQuotaBytes,
          total_used_bytes: totalUsedBytes,
          online_nodes: nodes.filter((n) => n.isActive && n.health === "healthy").length,
          total_nodes: nodes.length,
        },
        charts: {
          revenue_by_day: Array.from(dayBuckets.values()),
          orders_by_status: [
            { status: "paid", label: "Paid", count: paidOrders.length },
            { status: "awaiting_verification", label: "Awaiting Review", count: awaitingOrders.length },
            { status: "pending_payment", label: "Pending Payment", count: pendingOrders.length },
            { status: "cancelled", label: "Cancelled", count: cancelledOrders.length },
          ],
          quota_by_plan: Array.from(planMap.values()),
          node_snapshots: [...snapshots].reverse().map(serializeSnapshot),
        },
        marzban_stats: marzbanStats,
        nodes: nodes.map(serializeNode),
        orders: orders.slice(0, 50).map(serializeOrder),
        subscriptions: subscriptions.slice(0, 50).map((s) => ({
          ...serializeSubscription(s),
          customer_handle: s.customer?.handle || null,
          customer_name: s.customer?.displayName || null,
        })),
        customers: customers.slice(0, 50).map((c) => ({
          id: c.id,
          handle: c.handle,
          display_name: c.displayName,
          role: c.role,
          is_reseller: c.isReseller,
          reseller_code: c.resellerCode,
          order_count: c._count?.orders ?? 0,
          subscription_count: c._count?.subscriptions ?? 0,
          created_at: c.createdAt.toISOString(),
        })),
        config: configRow
          ? serializeConfig(configRow)
          : {
              trial_quota_gb: fallbackCfg.trialQuotaGb,
              trial_duration_days: fallbackCfg.trialDurationDays,
              reseller_commission_pct: fallbackCfg.resellerCommissionPct,
              auto_expire_enabled: fallbackCfg.autoExpireEnabled,
              auto_probe_enabled: fallbackCfg.autoProbeEnabled,
              probe_interval_sec: fallbackCfg.probeIntervalSec,
              maintenance_mode: fallbackCfg.maintenanceMode,
              announcement_text: fallbackCfg.announcementText,
              last_automation_run_at: null,
              last_automation_summary: null,
              updated_at: new Date().toISOString(),
            },
        audit_logs: auditLogs.map(serializeAuditLog),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get("/orders", async (_req, res, next) => {
    try {
      const orders = await prisma.order.findMany({
        orderBy: { createdAt: "desc" },
        take: 100,
      });
      res.json(orders.map(serializeOrder));
    } catch (err) {
      next(err);
    }
  });

  router.post("/orders/:orderCode/approve", async (req: AuthenticatedRequest, res, next) => {
    try {
      const order = await prisma.order.findUnique({ where: { orderCode: String(req.params.orderCode) } });
      if (!order) throw notFound("Order tidak ditemukan");
      if (order.status === "paid") throw conflict("Order sudah diverifikasi");
      if (order.status === "cancelled") throw badRequest("Order sudah dibatalkan");

      const cfg = await getPlatformConfig(prisma, cache);
      const commissionRate = cfg.resellerCommissionPct / 100;
      const now = new Date();
      let sub: VpnSubscription;
      let subscriptionId = order.subscriptionId;
      let commissionIdr = order.resellerCommissionIdr;

      if (order.tier === "addon") {
        if (!order.subscriptionId) {
          throw badRequest("Order add-on tidak terkait ke akun");
        }
        const targetSub = await prisma.vpnSubscription.findUnique({ where: { id: order.subscriptionId } });
        if (!targetSub) throw notFound("Subscription target tidak ditemukan");

        const currentGb = Math.max(1, Math.round(Number(targetSub.totalQuotaBytes) / 1024 ** 3));
        const newQuotaGb = currentGb + 50;
        let marzUser;
        try {
          marzUser = await marzban.modifyUser({
            username: targetSub.marzbanUsername,
            quotaGb: newQuotaGb,
            expiresAt: targetSub.expiresAt,
            status: "active",
          });
        } catch (err) {
          throw serviceUnavailable(err instanceof MarzbanError ? err.message : String(err));
        }

        sub = await prisma.vpnSubscription.update({
          where: { id: targetSub.id },
          data: {
            totalQuotaBytes: BigInt(marzUser.dataLimit),
            rawLinks: marzUser.links,
            status: marzUser.status,
          },
        });
      } else {
        const plan = resolvePlan(order.tier as TierCode, order.durationMonths, order.deviceCount);
        const existingSub = await prisma.vpnSubscription.findFirst({
          where: { customerId: order.customerId },
          orderBy: { createdAt: "desc" },
        });

        const baseStart = existingSub && existingSub.expiresAt > now ? existingSub.expiresAt : now;
        const newExpiry = new Date(baseStart.getTime() + plan.duration_days * 86400 * 1000);

        try {
          if (existingSub) {
            const marzUser = await marzban.modifyUser({
              username: existingSub.marzbanUsername,
              quotaGb: plan.total_quota_gb,
              expiresAt: newExpiry,
              status: "active",
              dataLimitResetStrategy: "month",
            });
            sub = await prisma.vpnSubscription.update({
              where: { id: existingSub.id },
              data: {
                planCode: plan.tier,
                maxDevices: plan.device_count,
                monthlyQuotaGb: plan.quota_per_device_gb,
                totalQuotaBytes: BigInt(marzUser.dataLimit),
                expiresAt: newExpiry,
                status: marzUser.status,
                marzbanSubUrl: marzUser.subscriptionUrl,
                rawLinks: marzUser.links,
              },
            });
          } else {
            const customer = await prisma.customerAccount.findUnique({ where: { id: order.customerId } });
            if (!customer) throw notFound("Customer tidak ditemukan");
            const username = generateMarzbanUsername(customer.displayName);
            const marzUser = await marzban.provisionUser({
              username,
              quotaGb: plan.total_quota_gb,
              expiresAt: newExpiry,
              dataLimitResetStrategy: "month",
            });
            sub = await prisma.vpnSubscription.create({
              data: {
                customerId: order.customerId,
                marzbanUsername: marzUser.username,
                subToken: generateSubToken(),
                planCode: plan.tier,
                maxDevices: plan.device_count,
                monthlyQuotaGb: plan.quota_per_device_gb,
                totalQuotaBytes: BigInt(marzUser.dataLimit),
                usedBytes: BigInt(marzUser.usedTraffic),
                status: marzUser.status,
                marzbanSubUrl: marzUser.subscriptionUrl,
                rawLinks: marzUser.links,
                expiresAt: newExpiry,
              },
            });
          }
        } catch (err) {
          if (err instanceof MarzbanError) {
            throw serviceUnavailable(err.message);
          }
          throw err;
        }

        subscriptionId = sub.id;
        if (order.resellerCode) {
          commissionIdr = Math.round(order.amountIdr * commissionRate);
        }
      }

      const updatedOrder = await prisma.order.update({
        where: { id: order.id },
        data: {
          subscriptionId,
          resellerCommissionIdr: commissionIdr,
          status: "paid",
          verifiedAt: now,
        },
      });

      await recordAudit(prisma, {
        actor: getActor(req),
        action: "APPROVE_ORDER",
        target: order.orderCode,
        detail: `Marked paid (${order.amountIdr} IDR) -> ${sub.marzbanUsername}`,
      });

      res.json({
        order: serializeOrder(updatedOrder),
        subscription: serializeSubscription(sub),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post("/orders/:orderCode/cancel", async (req: AuthenticatedRequest, res, next) => {
    try {
      const order = await prisma.order.findUnique({ where: { orderCode: String(req.params.orderCode) } });
      if (!order) throw notFound("Order tidak ditemukan");
      if (order.status === "paid") throw badRequest("Order yang sudah lunas tidak dapat dibatalkan");

      const updated = await prisma.order.update({
        where: { id: order.id },
        data: { status: "cancelled", resellerCommissionIdr: 0 },
      });

      await recordAudit(prisma, {
        actor: getActor(req),
        action: "CANCEL_ORDER",
        target: order.orderCode,
        detail: "Order cancelled by operator",
      });

      res.json(serializeOrder(updated));
    } catch (err) {
      next(err);
    }
  });

  router.get("/subscriptions", async (_req, res, next) => {
    try {
      const subs = await prisma.vpnSubscription.findMany({
        orderBy: { createdAt: "desc" },
        take: 100,
        include: { customer: { select: { handle: true, displayName: true } } },
      });
      res.json(
        subs.map((s) => ({
          ...serializeSubscription(s),
          customer_handle: s.customer?.handle || null,
          customer_name: s.customer?.displayName || null,
        })),
      );
    } catch (err) {
      next(err);
    }
  });

  router.patch("/subscriptions/:subId", async (req: AuthenticatedRequest, res, next) => {
    try {
      const payload = subPatchSchema.parse(req.body);
      const sub = await prisma.vpnSubscription.findUnique({ where: { id: String(req.params.subId) } });
      if (!sub) throw notFound("Subscription tidak ditemukan");

      const currentGb = Math.max(1, Math.round(Number(sub.totalQuotaBytes) / 1024 ** 3));
      const targetQuotaGb = payload.add_quota_gb ? currentGb + payload.add_quota_gb : currentGb;
      const baseExpiry = sub.expiresAt > new Date() ? sub.expiresAt : new Date();
      const targetExpiry = payload.extend_days
        ? new Date(baseExpiry.getTime() + payload.extend_days * 86400 * 1000)
        : sub.expiresAt;
      const targetStatus = payload.status || sub.status;
      const marzStatus = targetStatus === "expired" || targetStatus === "disabled" ? "disabled" : "active";

      let updatedLinks = Array.isArray(sub.rawLinks) ? sub.rawLinks : [];
      let updatedQuotaBytes = BigInt(targetQuotaGb * 1024 ** 3);
      try {
        const marzUser = await marzban.modifyUser({
          username: sub.marzbanUsername,
          quotaGb: targetQuotaGb,
          expiresAt: targetExpiry,
          status: marzStatus,
        });
        updatedQuotaBytes = BigInt(marzUser.dataLimit || targetQuotaGb * 1024 ** 3);
        if (marzUser.links.length > 0) updatedLinks = marzUser.links;
      } catch (err) {
        if (err instanceof MarzbanError) {
          throw serviceUnavailable(err.message);
        }
        throw err;
      }

      const updated = await prisma.vpnSubscription.update({
        where: { id: sub.id },
        data: {
          status: targetStatus,
          totalQuotaBytes: updatedQuotaBytes,
          expiresAt: targetExpiry,
          rawLinks: updatedLinks,
        },
      });

      await recordAudit(prisma, {
        actor: getActor(req),
        action: "SUBSCRIPTION_UPDATED",
        target: sub.marzbanUsername,
        detail: `status=${targetStatus}, quota=${targetQuotaGb}GB`,
      });

      res.json(serializeSubscription(updated));
    } catch (err) {
      next(err);
    }
  });

  router.get("/customers", async (_req, res, next) => {
    try {
      const customers = await prisma.customerAccount.findMany({
        orderBy: { createdAt: "desc" },
        take: 100,
        include: {
          _count: { select: { orders: true, subscriptions: true } },
        },
      });
      res.json(
        customers.map((c) => ({
          id: c.id,
          handle: c.handle,
          display_name: c.displayName,
          role: c.role,
          is_reseller: c.isReseller,
          reseller_code: c.resellerCode,
          order_count: c._count?.orders ?? 0,
          subscription_count: c._count?.subscriptions ?? 0,
          created_at: c.createdAt.toISOString(),
        })),
      );
    } catch (err) {
      next(err);
    }
  });

  router.post("/nodes", async (req: AuthenticatedRequest, res, next) => {
    try {
      const payload = nodeCreateSchema.parse(req.body);
      const exists = await prisma.vpnNodeStatus.findUnique({ where: { code: payload.code } });
      if (exists) throw conflict(`Node code ${payload.code} sudah terdaftar`);

      const created = await prisma.vpnNodeStatus.create({
        data: {
          code: payload.code,
          name: payload.name,
          city: payload.city,
          country: payload.country,
          role: payload.role,
          protocols: payload.protocols,
          routeNote: payload.route_note,
          health: "healthy",
          baselineRttMs: payload.baseline_rtt_ms,
          probeLatencyMs: null,
          isActive: payload.is_active,
          isCommercialAllowed: payload.is_commercial_allowed,
          host: payload.host ?? null,
          probePort: payload.probe_port ?? null,
          cpuCores: payload.cpu_cores ?? null,
          ramTotalMb: payload.ram_total_mb ?? null,
          diskTotalGb: payload.disk_total_gb ?? null,
          diskUsedGb: payload.disk_used_gb ?? null,
          uptimeLabel: payload.uptime_label ?? null,
        },
      });
      await cache.del(NODES_CACHE_KEY);
      await recordAudit(prisma, {
        actor: getActor(req),
        action: "NODE_CREATED",
        target: created.code,
        detail: `${created.city}, ${created.country} (${created.host || "manual"})`,
      });
      res.status(201).json(serializeNode(created));
    } catch (err) {
      next(err);
    }
  });

  router.patch("/nodes/:nodeCode", async (req: AuthenticatedRequest, res, next) => {
    try {
      const payload = nodePatchSchema.parse(req.body);
      const node = await prisma.vpnNodeStatus.findUnique({ where: { code: String(req.params.nodeCode) } });
      if (!node) throw notFound("Node tidak ditemukan");

      const updated = await prisma.vpnNodeStatus.update({
        where: { id: node.id },
        data: {
          ...(payload.name !== undefined ? { name: payload.name } : {}),
          ...(payload.city !== undefined ? { city: payload.city } : {}),
          ...(payload.country !== undefined ? { country: payload.country } : {}),
          ...(payload.role !== undefined ? { role: payload.role } : {}),
          ...(payload.protocols !== undefined ? { protocols: payload.protocols } : {}),
          ...(payload.route_note !== undefined ? { routeNote: payload.route_note } : {}),
          ...(payload.health !== undefined ? { health: payload.health } : {}),
          ...(payload.probe_latency_ms !== undefined ? { probeLatencyMs: payload.probe_latency_ms } : {}),
          ...(payload.is_active !== undefined ? { isActive: payload.is_active } : {}),
          ...(payload.is_commercial_allowed !== undefined
            ? { isCommercialAllowed: payload.is_commercial_allowed }
            : {}),
          ...(payload.host !== undefined ? { host: payload.host } : {}),
          ...(payload.probe_port !== undefined ? { probePort: payload.probe_port } : {}),
          ...(payload.cpu_cores !== undefined ? { cpuCores: payload.cpu_cores } : {}),
          ...(payload.cpu_load_pct !== undefined ? { cpuLoadPct: payload.cpu_load_pct } : {}),
          ...(payload.ram_total_mb !== undefined ? { ramTotalMb: payload.ram_total_mb } : {}),
          ...(payload.ram_used_mb !== undefined ? { ramUsedMb: payload.ram_used_mb } : {}),
          ...(payload.disk_total_gb !== undefined ? { diskTotalGb: payload.disk_total_gb } : {}),
          ...(payload.disk_used_gb !== undefined ? { diskUsedGb: payload.disk_used_gb } : {}),
          ...(payload.uptime_label !== undefined ? { uptimeLabel: payload.uptime_label } : {}),
        },
      });
      await cache.del(NODES_CACHE_KEY);
      await recordAudit(prisma, {
        actor: getActor(req),
        action: "NODE_UPDATED",
        target: updated.code,
        detail: `health=${updated.health}, active=${updated.isActive}, commercial=${updated.isCommercialAllowed}`,
      });
      res.json(serializeNode(updated));
    } catch (err) {
      next(err);
    }
  });

  router.delete("/nodes/:nodeCode", async (req: AuthenticatedRequest, res, next) => {
    try {
      const node = await prisma.vpnNodeStatus.findUnique({ where: { code: String(req.params.nodeCode) } });
      if (!node) throw notFound("Node tidak ditemukan");
      await prisma.vpnNodeStatus.delete({ where: { id: node.id } });
      await cache.del(NODES_CACHE_KEY);
      await recordAudit(prisma, {
        actor: getActor(req),
        action: "NODE_DELETED",
        target: node.code,
        detail: `Removed node ${node.name}`,
      });
      res.json({ ok: true, code: node.code });
    } catch (err) {
      next(err);
    }
  });

  router.post("/nodes/:nodeCode/probe", async (req: AuthenticatedRequest, res, next) => {
    try {
      const node = await prisma.vpnNodeStatus.findUnique({ where: { code: String(req.params.nodeCode) } });
      if (!node) throw notFound("Node tidak ditemukan");
      if (!node.host || !node.probePort) {
        throw badRequest("Node belum memiliki konfigurasi host & probe_port TCP");
      }

      const probe = await defaultTcpProbe(node.host, node.probePort);
      const nextHealth = probe.reachable
        ? (probe.latencyMs || 0) > 400
          ? "degraded"
          : "healthy"
        : "degraded";
      const updated = await prisma.vpnNodeStatus.update({
        where: { id: node.id },
        data: {
          probeLatencyMs: probe.latencyMs,
          health: node.health === "maintenance" ? "maintenance" : nextHealth,
        },
      });

      const ramPct =
        updated.ramTotalMb && updated.ramUsedMb !== null
          ? Number(((updated.ramUsedMb / updated.ramTotalMb) * 100).toFixed(1))
          : 0;
      const diskPct =
        updated.diskTotalGb && updated.diskUsedGb !== null
          ? Number(((updated.diskUsedGb / updated.diskTotalGb) * 100).toFixed(1))
          : 0;

      await prisma.nodeMetricSnapshot.create({
        data: {
          nodeCode: updated.code,
          latencyMs: probe.latencyMs ?? updated.baselineRttMs,
          cpuPct: updated.cpuLoadPct ?? 0,
          ramPct,
          diskPct,
          activeUsers: 0,
          totalTrafficBytes: BigInt(Number(updated.rxBytes || 0) + Number(updated.txBytes || 0)),
          health: updated.health,
        },
      });

      await cache.del(NODES_CACHE_KEY);
      await recordAudit(prisma, {
        actor: getActor(req),
        action: "NODE_PROBE",
        target: updated.code,
        detail: probe.reachable ? `TCP OK in ${probe.latencyMs}ms` : "TCP timeout/unreachable",
      });

      res.json({
        reachable: probe.reachable,
        latency_ms: probe.latencyMs,
        node: serializeNode(updated),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get("/config", async (_req, res, next) => {
    try {
      const cfg = await prisma.platformConfig.findUnique({ where: { id: "default" } });
      if (cfg) return res.json(serializeConfig(cfg));
      const fallback = await getPlatformConfig(prisma, cache);
      return res.json({
        trial_quota_gb: fallback.trialQuotaGb,
        trial_duration_days: fallback.trialDurationDays,
        reseller_commission_pct: fallback.resellerCommissionPct,
        auto_expire_enabled: fallback.autoExpireEnabled,
        auto_probe_enabled: fallback.autoProbeEnabled,
        probe_interval_sec: fallback.probeIntervalSec,
        maintenance_mode: fallback.maintenanceMode,
        announcement_text: fallback.announcementText,
        last_automation_run_at: null,
        last_automation_summary: null,
        updated_at: new Date().toISOString(),
      });
    } catch (err) {
      return next(err);
    }
  });

  router.patch("/config", async (req: AuthenticatedRequest, res, next) => {
    try {
      const payload = configPatchSchema.parse(req.body);
      const updated = await prisma.platformConfig.upsert({
        where: { id: "default" },
        create: {
          id: "default",
          trialQuotaGb: payload.trial_quota_gb ?? 1,
          trialDurationDays: payload.trial_duration_days ?? 7,
          resellerCommissionPct: payload.reseller_commission_pct ?? 15,
          autoExpireEnabled: payload.auto_expire_enabled ?? true,
          autoProbeEnabled: payload.auto_probe_enabled ?? true,
          probeIntervalSec: payload.probe_interval_sec ?? 300,
          maintenanceMode: payload.maintenance_mode ?? false,
          announcementText: payload.announcement_text ?? "",
        },
        update: {
          ...(payload.trial_quota_gb !== undefined ? { trialQuotaGb: payload.trial_quota_gb } : {}),
          ...(payload.trial_duration_days !== undefined ? { trialDurationDays: payload.trial_duration_days } : {}),
          ...(payload.reseller_commission_pct !== undefined
            ? { resellerCommissionPct: payload.reseller_commission_pct }
            : {}),
          ...(payload.auto_expire_enabled !== undefined ? { autoExpireEnabled: payload.auto_expire_enabled } : {}),
          ...(payload.auto_probe_enabled !== undefined ? { autoProbeEnabled: payload.auto_probe_enabled } : {}),
          ...(payload.probe_interval_sec !== undefined ? { probeIntervalSec: payload.probe_interval_sec } : {}),
          ...(payload.maintenance_mode !== undefined ? { maintenanceMode: payload.maintenance_mode } : {}),
          ...(payload.announcement_text !== undefined ? { announcementText: payload.announcement_text } : {}),
        },
      });
      await cache.del(CONFIG_CACHE_KEY);
      await recordAudit(prisma, {
        actor: getActor(req),
        action: "CONFIG_UPDATED",
        target: "platform_config",
        detail: `trial=${updated.trialQuotaGb}GB/${updated.trialDurationDays}d comm=${updated.resellerCommissionPct}%`,
      });
      res.json(serializeConfig(updated));
    } catch (err) {
      next(err);
    }
  });

  router.post("/automation/run", async (req: AuthenticatedRequest, res, next) => {
    try {
      const result = await runAutomationCycle({
        prisma,
        cache,
        marzban,
        actor: getActor(req),
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.patch("/users/:customerId/role", async (req: AuthenticatedRequest, res, next) => {
    try {
      const payload = rolePatchSchema.parse(req.body);
      const existing = await prisma.customerAccount.findUnique({ where: { id: String(req.params.customerId) } });
      if (!existing) throw notFound("Akun tidak ditemukan");

      const updated = await prisma.customerAccount.update({
        where: { id: existing.id },
        data: {
          role: payload.role,
          isReseller: payload.role === "RESELLER" ? true : existing.isReseller,
        },
      });

      await recordAudit(prisma, {
        actor: getActor(req),
        action: "USER_ROLE_UPDATED",
        target: updated.handle,
        detail: `Role updated to ${updated.role}`,
      });

      res.json({
        id: updated.id,
        handle: updated.handle,
        display_name: updated.displayName,
        role: updated.role,
        is_reseller: updated.isReseller,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
