import type { PrismaClient, VpnSubscription } from "@prisma/client";
import { CACHE_KEYS } from "../../config/cacheKeys";
import { resolvePlan, type TierCode } from "../../config/catalog";
import { MarzbanError, type MarzbanGatewayPort } from "../../integrations/marzban.client";
import { defaultTcpProbe, getPlatformConfig, recordAudit } from "../../jobs/automation.job";
import { badRequest, conflict, notFound, serviceUnavailable } from "../../lib/errors";
import type { CacheService } from "../../lib/redis";
import { generateMarzbanUsername, generateSubToken } from "../../lib/security";
import {
  serializeAuditLog,
  serializeConfig,
  serializeNode,
  serializeOrder,
  serializeSnapshot,
  serializeSubscription,
} from "../../lib/serializers";
import type { ConfigPatchInput, NodeCreateInput, NodePatchInput, SubPatchInput } from "./admin.schema";

export interface AdminDeps {
  prisma: PrismaClient;
  cache: CacheService;
  marzban: MarzbanGatewayPort;
}

export async function getAdminOverview(deps: AdminDeps) {
  const { prisma, marzban } = deps;
  const [orders, subscriptions, customers, nodes, snapshots, configRow, auditLogs, marzbanStats] =
    await Promise.all([
      prisma.order.findMany({ orderBy: { createdAt: "desc" } }),
      prisma.vpnSubscription.findMany({
        orderBy: { createdAt: "desc" },
        include: { customer: { select: { handle: true, displayName: true, role: true } } },
      }),
      prisma.customerAccount.findMany({
        orderBy: { createdAt: "desc" },
        include: { _count: { select: { orders: true, subscriptions: true } } },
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

  const dayBuckets = new Map<string, { label: string; revenue_idr: number; order_count: number }>();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(Date.now() - offset * 86400 * 1000);
    const key = d.toISOString().slice(0, 10);
    dayBuckets.set(key, { label: key.slice(5), revenue_idr: 0, order_count: 0 });
  }
  for (const ord of orders) {
    const bucket = dayBuckets.get(ord.createdAt.toISOString().slice(0, 10));
    if (bucket) {
      bucket.order_count += 1;
      if (ord.status === "paid") bucket.revenue_idr += ord.amountIdr;
    }
  }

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
  return {
    kpis: {
      total_revenue_idr: paidOrders.reduce((acc, o) => acc + o.amountIdr, 0),
      reseller_commissions_idr: paidOrders.reduce((acc, o) => acc + o.resellerCommissionIdr, 0),
      paid_orders: paidOrders.length,
      awaiting_verification_orders: awaitingOrders.length,
      pending_orders: pendingOrders.length,
      cancelled_orders: cancelledOrders.length,
      total_customers: customers.length,
      active_subscriptions: subscriptions.filter((s) => s.status === "active").length,
      trial_subscriptions: subscriptions.filter((s) => s.planCode === "trial").length,
      expired_subscriptions: subscriptions.filter((s) => s.status === "expired" || s.status === "disabled").length,
      total_quota_bytes: subscriptions.reduce((acc, s) => acc + Number(s.totalQuotaBytes), 0),
      total_used_bytes: subscriptions.reduce((acc, s) => acc + Number(s.usedBytes), 0),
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
  };
}

export async function approveOrder(deps: AdminDeps, orderCode: string, actor: string) {
  const { prisma, cache, marzban } = deps;
  const order = await prisma.order.findUnique({ where: { orderCode } });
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
    if (!order.subscriptionId) throw badRequest("Order add-on tidak terkait ke akun");
    const targetSub = await prisma.vpnSubscription.findUnique({ where: { id: order.subscriptionId } });
    if (!targetSub) throw notFound("Subscription target tidak ditemukan");

    const currentGb = Math.max(1, Math.round(Number(targetSub.totalQuotaBytes) / 1024 ** 3));
    let marzUser;
    try {
      marzUser = await marzban.modifyUser({
        username: targetSub.marzbanUsername,
        quotaGb: currentGb + 50,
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
        const marzUser = await marzban.provisionUser({
          username: generateMarzbanUsername(customer.displayName),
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
      if (err instanceof MarzbanError) throw serviceUnavailable(err.message);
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
    actor,
    action: "APPROVE_ORDER",
    target: order.orderCode,
    detail: `Marked paid (${order.amountIdr} IDR) -> ${sub.marzbanUsername}`,
  });

  return { order: serializeOrder(updatedOrder), subscription: serializeSubscription(sub) };
}

export async function cancelOrder(prisma: PrismaClient, orderCode: string, actor: string) {
  const order = await prisma.order.findUnique({ where: { orderCode } });
  if (!order) throw notFound("Order tidak ditemukan");
  if (order.status === "paid") throw badRequest("Order yang sudah lunas tidak dapat dibatalkan");

  const updated = await prisma.order.update({
    where: { id: order.id },
    data: { status: "cancelled", resellerCommissionIdr: 0 },
  });

  await recordAudit(prisma, {
    actor,
    action: "CANCEL_ORDER",
    target: order.orderCode,
    detail: "Order cancelled by operator",
  });

  return serializeOrder(updated);
}

export async function updateSubscription(
  deps: AdminDeps,
  subId: string,
  payload: SubPatchInput,
  actor: string,
) {
  const { prisma, marzban } = deps;
  const sub = await prisma.vpnSubscription.findUnique({ where: { id: subId } });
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
    if (err instanceof MarzbanError) throw serviceUnavailable(err.message);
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
    actor,
    action: "SUBSCRIPTION_UPDATED",
    target: sub.marzbanUsername,
    detail: `status=${targetStatus}, quota=${targetQuotaGb}GB`,
  });

  return serializeSubscription(updated);
}

export async function createNode(
  deps: Pick<AdminDeps, "prisma" | "cache">,
  payload: NodeCreateInput,
  actor: string,
) {
  const { prisma, cache } = deps;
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
  await cache.del(CACHE_KEYS.nodesStatus);
  await recordAudit(prisma, {
    actor,
    action: "NODE_CREATED",
    target: created.code,
    detail: `${created.city}, ${created.country} (${created.host || "manual"})`,
  });
  return serializeNode(created);
}

export async function updateNode(
  deps: Pick<AdminDeps, "prisma" | "cache">,
  nodeCode: string,
  payload: NodePatchInput,
  actor: string,
) {
  const { prisma, cache } = deps;
  const node = await prisma.vpnNodeStatus.findUnique({ where: { code: nodeCode } });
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
  await cache.del(CACHE_KEYS.nodesStatus);
  await recordAudit(prisma, {
    actor,
    action: "NODE_UPDATED",
    target: updated.code,
    detail: `health=${updated.health}, active=${updated.isActive}, commercial=${updated.isCommercialAllowed}`,
  });
  return serializeNode(updated);
}

export async function deleteNode(
  deps: Pick<AdminDeps, "prisma" | "cache">,
  nodeCode: string,
  actor: string,
) {
  const { prisma, cache } = deps;
  const node = await prisma.vpnNodeStatus.findUnique({ where: { code: nodeCode } });
  if (!node) throw notFound("Node tidak ditemukan");
  await prisma.vpnNodeStatus.delete({ where: { id: node.id } });
  await cache.del(CACHE_KEYS.nodesStatus);
  await recordAudit(prisma, {
    actor,
    action: "NODE_DELETED",
    target: node.code,
    detail: `Removed node ${node.name}`,
  });
  return { ok: true, code: node.code };
}

export async function probeNode(
  deps: Pick<AdminDeps, "prisma" | "cache">,
  nodeCode: string,
  actor: string,
) {
  const { prisma, cache } = deps;
  const node = await prisma.vpnNodeStatus.findUnique({ where: { code: nodeCode } });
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

  await cache.del(CACHE_KEYS.nodesStatus);
  await recordAudit(prisma, {
    actor,
    action: "NODE_PROBE",
    target: updated.code,
    detail: probe.reachable ? `TCP OK in ${probe.latencyMs}ms` : "TCP timeout/unreachable",
  });

  return { reachable: probe.reachable, latency_ms: probe.latencyMs, node: serializeNode(updated) };
}

export async function updatePlatformConfig(
  deps: Pick<AdminDeps, "prisma" | "cache">,
  payload: ConfigPatchInput,
  actor: string,
) {
  const { prisma, cache } = deps;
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
  await cache.del(CACHE_KEYS.platformConfig);
  await recordAudit(prisma, {
    actor,
    action: "CONFIG_UPDATED",
    target: "platform_config",
    detail: `trial=${updated.trialQuotaGb}GB/${updated.trialDurationDays}d comm=${updated.resellerCommissionPct}%`,
  });
  return serializeConfig(updated);
}

export async function updateCustomerRole(
  prisma: PrismaClient,
  customerId: string,
  role: "USER" | "RESELLER" | "ADMIN",
  actor: string,
) {
  const existing = await prisma.customerAccount.findUnique({ where: { id: customerId } });
  if (!existing) throw notFound("Akun tidak ditemukan");

  const updated = await prisma.customerAccount.update({
    where: { id: existing.id },
    data: {
      role,
      isReseller: role === "RESELLER" ? true : existing.isReseller,
    },
  });

  await recordAudit(prisma, {
    actor,
    action: "USER_ROLE_UPDATED",
    target: updated.handle,
    detail: `Role updated to ${updated.role}`,
  });

  return {
    id: updated.id,
    handle: updated.handle,
    display_name: updated.displayName,
    role: updated.role,
    is_reseller: updated.isReseller,
  };
}
