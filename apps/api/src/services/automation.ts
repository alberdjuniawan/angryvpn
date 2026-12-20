import net from "node:net";
import type { PrismaClient } from "@prisma/client";
import { env } from "../config/env";
import type { CacheService } from "../lib/redis";
import type { MarzbanGatewayPort, MarzbanSystemStats } from "./marzban";
import { NODES_CACHE_KEY } from "../routes/public";

export const CONFIG_CACHE_KEY = "angryvpn:platform:config:v1";

export type TcpProbeFn = (
  host: string,
  port: number,
  timeoutMs?: number,
) => Promise<{ reachable: boolean; latencyMs: number | null }>;

export function defaultTcpProbe(
  host: string,
  port: number,
  timeoutMs = 2500,
): Promise<{ reachable: boolean; latencyMs: number | null }> {
  return new Promise((resolve) => {
    const start = performance.now();
    const socket = net.createConnection({ host, port });
    let settled = false;

    const finish = (reachable: boolean) => {
      if (settled) return;
      settled = true;
      const elapsed = Math.max(1, Math.round(performance.now() - start));
      socket.destroy();
      resolve({ reachable, latencyMs: reachable ? elapsed : null });
    };

    socket.setTimeout(timeoutMs);
    socket.unref();
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
  });
}

export async function recordAudit(
  prisma: PrismaClient,
  params: { actor: string; action: string; target: string; detail: string },
) {
  try {
    await prisma.adminAuditLog.create({
      data: {
        actor: params.actor.slice(0, 120),
        action: params.action.slice(0, 48),
        target: params.target.slice(0, 80),
        detail: params.detail.slice(0, 240),
      },
    });
  } catch {
    // audit log persistence should never crash request flow
  }
}

export async function getPlatformConfig(prisma: PrismaClient, cache?: CacheService) {
  if (cache) {
    const cached = await cache.getJson<{
      trialQuotaGb: number;
      trialDurationDays: number;
      resellerCommissionPct: number;
      autoExpireEnabled: boolean;
      autoProbeEnabled: boolean;
      probeIntervalSec: number;
      maintenanceMode: boolean;
      announcementText: string;
    }>(CONFIG_CACHE_KEY);
    if (cached) return cached;
  }

  const row = await prisma.platformConfig.findUnique({ where: { id: "default" } });
  const resolved = row || {
    id: "default",
    trialQuotaGb: env.trialQuotaGb,
    trialDurationDays: env.trialDurationDays,
    resellerCommissionPct: Math.round(env.resellerCommissionRate * 100),
    autoExpireEnabled: true,
    autoProbeEnabled: true,
    probeIntervalSec: 300,
    maintenanceMode: false,
    announcementText: "Split routing aktif untuk aplikasi China & perbankan Indonesia.",
    lastAutomationRunAt: null,
    lastAutomationSummary: null,
    updatedAt: new Date(),
  };

  if (cache) {
    await cache.setJson(CONFIG_CACHE_KEY, resolved, 60);
  }
  return resolved;
}

export async function runAutomationCycle(deps: {
  prisma: PrismaClient;
  cache: CacheService;
  marzban: MarzbanGatewayPort;
  actor?: string;
  probeFn?: TcpProbeFn;
}) {
  const { prisma, cache, marzban, actor = "automation-scheduler" } = deps;
  const probeFn = deps.probeFn || defaultTcpProbe;
  const now = new Date();
  const cfg = await prisma.platformConfig.findUnique({ where: { id: "default" } });

  let expiredCount = 0;
  let syncedSubs = 0;
  let probedNodes = 0;

  // 1. Auto-expire overdue subscriptions
  if (!cfg || cfg.autoExpireEnabled) {
    const overdue = await prisma.vpnSubscription.findMany({
      where: {
        status: { in: ["active", "trial"] },
      },
    });
    for (const sub of overdue) {
      if (sub.expiresAt < now) {
        try {
          await marzban.modifyUser({
            username: sub.marzbanUsername,
            quotaGb: Math.max(1, Math.round(Number(sub.totalQuotaBytes) / 1024 ** 3)),
            expiresAt: sub.expiresAt,
            status: "disabled",
          });
        } catch {
          // continue expiring DB state even if user already expired upstream
        }
        await prisma.vpnSubscription.update({
          where: { id: sub.id },
          data: { status: "expired" },
        });
        expiredCount += 1;
      }
    }
  }

  // 2. Sync live usage from Marzban panel
  const marzbanStats: MarzbanSystemStats | null = await marzban.getSystemStats();
  const activeSubs = await prisma.vpnSubscription.findMany({
    where: { status: { in: ["active", "trial"] } },
  });
  for (const sub of activeSubs) {
    try {
      const fresh = await marzban.getUser(sub.marzbanUsername);
      await prisma.vpnSubscription.update({
        where: { id: sub.id },
        data: {
          usedBytes: BigInt(fresh.usedTraffic),
          status: fresh.status,
          ...(fresh.dataLimit ? { totalQuotaBytes: BigInt(fresh.dataLimit) } : {}),
        },
      });
      syncedSubs += 1;
    } catch {
      // keep existing reading on transient failure
    }
  }

  // 3. Probe nodes with configured host:probePort and capture telemetry snapshots
  const nodes = await prisma.vpnNodeStatus.findMany({ orderBy: [{ role: "asc" }, { code: "asc" }] });
  const activeUserCount = activeSubs.length;

  for (const node of nodes) {
    if (!node.isActive) continue;

    let latencyMs = node.probeLatencyMs ?? node.baselineRttMs;
    let nextHealth = node.health;
    let cpuPct = node.cpuLoadPct ?? 0;
    let ramUsedMb = node.ramUsedMb ?? 0;
    let ramTotalMb = node.ramTotalMb ?? 0;
    let rxBytes = Number(node.rxBytes || 0);
    let txBytes = Number(node.txBytes || 0);

    if (node.host && node.probePort && (!cfg || cfg.autoProbeEnabled)) {
      const result = await probeFn(node.host, node.probePort);
      probedNodes += 1;
      if (result.reachable && result.latencyMs !== null) {
        latencyMs = result.latencyMs;
        if (node.health !== "maintenance") {
          nextHealth = latencyMs > 400 ? "degraded" : "healthy";
        }
      } else if (node.health !== "maintenance") {
        nextHealth = "degraded";
      }
    }

    // Update jkt-exit-01 / local Marzban node with live Docker Marzban resource metrics when reachable
    if (node.code === "jkt-exit-01" && marzbanStats) {
      cpuPct = Number(marzbanStats.cpu_usage.toFixed(1));
      ramTotalMb = Math.round(marzbanStats.mem_total / (1024 * 1024));
      ramUsedMb = Math.round(marzbanStats.mem_used / (1024 * 1024));
      rxBytes = marzbanStats.incoming_bandwidth;
      txBytes = marzbanStats.outgoing_bandwidth;
      await prisma.vpnNodeStatus.update({
        where: { id: node.id },
        data: {
          probeLatencyMs: latencyMs,
          health: nextHealth,
          cpuCores: marzbanStats.cpu_cores,
          cpuLoadPct: cpuPct,
          ramTotalMb,
          ramUsedMb,
          rxBytes: BigInt(rxBytes),
          txBytes: BigInt(txBytes),
        },
      });
    } else if (node.host && node.probePort) {
      await prisma.vpnNodeStatus.update({
        where: { id: node.id },
        data: {
          probeLatencyMs: latencyMs,
          health: nextHealth,
        },
      });
    }

    const ramPct = ramTotalMb > 0 ? Number(((ramUsedMb / ramTotalMb) * 100).toFixed(1)) : 0;
    const diskPct =
      node.diskTotalGb && node.diskUsedGb !== null
        ? Number(((node.diskUsedGb / node.diskTotalGb) * 100).toFixed(1))
        : 0;

    if (node.host || node.code === "beto-lab" || node.code === "jkt-exit-01") {
      await prisma.nodeMetricSnapshot.create({
        data: {
          nodeCode: node.code,
          latencyMs,
          cpuPct,
          ramPct,
          diskPct,
          activeUsers: activeUserCount,
          totalTrafficBytes: BigInt(rxBytes + txBytes),
          health: nextHealth,
        },
      });
    }
  }

  const summary = `Synced ${syncedSubs} subs, expired ${expiredCount}, probed ${probedNodes} servers`;
  await prisma.platformConfig.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      trialQuotaGb: env.trialQuotaGb,
      trialDurationDays: env.trialDurationDays,
      resellerCommissionPct: Math.round(env.resellerCommissionRate * 100),
      lastAutomationRunAt: now,
      lastAutomationSummary: summary,
    },
    update: {
      lastAutomationRunAt: now,
      lastAutomationSummary: summary,
    },
  });

  await cache.del(NODES_CACHE_KEY, CONFIG_CACHE_KEY);
  await recordAudit(prisma, {
    actor,
    action: "AUTOMATION_SYNC",
    target: "fleet",
    detail: summary,
  });

  return {
    expired_count: expiredCount,
    synced_subs: syncedSubs,
    probed_nodes: probedNodes,
    marzban_stats: marzbanStats,
    ran_at: now.toISOString(),
    summary,
  };
}
