import type { PrismaClient } from "@prisma/client";
import { env } from "../config/env";
import { hashPassword, normalizeHandle } from "../lib/security";

export const DEFAULT_NODES = [
  {
    code: "lax-cmin2",
    name: "Los Angeles CMIN2 Entry",
    city: "Los Angeles",
    country: "United States",
    role: "entry",
    protocols: ["VLESS-Reality TCP 443", "Hysteria2 QUIC"],
    routeNote: "Rute CMIN2 / CN2 GIA untuk China Mobile, Telecom, & Unicom saat jam sibuk",
    health: "healthy",
    baselineRttMs: 148,
    probeLatencyMs: null as number | null,
    isActive: true,
    isCommercialAllowed: true,
    host: null as string | null,
    probePort: null as number | null,
    cpuCores: null as number | null,
    cpuLoadPct: null as number | null,
    ramTotalMb: null as number | null,
    ramUsedMb: null as number | null,
    diskTotalGb: null as number | null,
    diskUsedGb: null as number | null,
    rxBytes: BigInt(0),
    txBytes: BigInt(0),
    uptimeLabel: null as string | null,
  },
  {
    code: "sg-entry-01",
    name: "Singapore Direct Entry",
    city: "Singapore",
    country: "Singapore",
    role: "entry",
    protocols: ["VLESS-Reality TCP 443", "VLESS-WS CDN Fallback"],
    routeNote: "Hop tercepat ke Exit Jakarta dan akses layanan Asia Tenggara",
    health: "healthy",
    baselineRttMs: 96,
    probeLatencyMs: null as number | null,
    isActive: true,
    isCommercialAllowed: true,
    host: null as string | null,
    probePort: null as number | null,
    cpuCores: null as number | null,
    cpuLoadPct: null as number | null,
    ramTotalMb: null as number | null,
    ramUsedMb: null as number | null,
    diskTotalGb: null as number | null,
    diskUsedGb: null as number | null,
    rxBytes: BigInt(0),
    txBytes: BigInt(0),
    uptimeLabel: null as string | null,
  },
  {
    code: "tyo-entry-01",
    name: "Tokyo Eyeball Entry",
    city: "Tokyo",
    country: "Japan",
    role: "entry",
    protocols: ["VLESS-Reality TCP 443", "Hysteria2 QUIC"],
    routeNote: "Cadangan Asia Timur berkapasitas tinggi untuk kuliah daring dan Google Scholar",
    health: "healthy",
    baselineRttMs: 84,
    probeLatencyMs: null as number | null,
    isActive: true,
    isCommercialAllowed: true,
    host: null as string | null,
    probePort: null as number | null,
    cpuCores: null as number | null,
    cpuLoadPct: null as number | null,
    ramTotalMb: null as number | null,
    ramUsedMb: null as number | null,
    diskTotalGb: null as number | null,
    diskUsedGb: null as number | null,
    rxBytes: BigInt(0),
    txBytes: BigInt(0),
    uptimeLabel: null as string | null,
  },
  {
    code: "jkt-exit-01",
    name: "Jakarta Residential Exit",
    city: "Jakarta",
    country: "Indonesia",
    role: "exit",
    protocols: ["Freedom Relay"],
    routeNote: "Exit IP Indonesia asli untuk m-banking BCA/Mandiri, Vidio, Shopee ID, dan portal akademik",
    health: "healthy",
    baselineRttMs: 22,
    probeLatencyMs: null as number | null,
    isActive: true,
    isCommercialAllowed: true,
    host: "marzban",
    probePort: 8000,
    cpuCores: null as number | null,
    cpuLoadPct: null as number | null,
    ramTotalMb: null as number | null,
    ramUsedMb: null as number | null,
    diskTotalGb: null as number | null,
    diskUsedGb: null as number | null,
    rxBytes: BigInt(0),
    txBytes: BigInt(0),
    uptimeLabel: "Local Marzban Docker Xray-core",
  },
  {
    code: "beto-lab",
    name: "Server Beto · alberd-pg (Live Initial Node)",
    city: "Jakarta",
    country: "Indonesia",
    role: "exit",
    protocols: ["VLESS-WS TLS 443", "Xray 127.0.0.1:10086"],
    routeNote: "Node server awal milik owner (proxy.bccdev.id:11029) untuk uji koneksi & trafik riil",
    health: "healthy",
    baselineRttMs: 26,
    probeLatencyMs: 26,
    isActive: true,
    isCommercialAllowed: false,
    host: "proxy.bccdev.id",
    probePort: 11029,
    cpuCores: 2,
    cpuLoadPct: 2.5,
    ramTotalMb: 3891,
    ramUsedMb: 1331,
    diskTotalGb: 30,
    diskUsedGb: 28,
    rxBytes: BigInt("8946613492"),
    txBytes: BigInt("8614306439"),
    uptimeLabel: "alberd-pg · 14d 19h (xray+nginx+docker active)",
  },
];

export async function seedDefaultData(prisma: PrismaClient): Promise<void> {
  const existing = await prisma.vpnNodeStatus.findMany({ select: { code: true, host: true } });
  const byCode = new Map(existing.map((n) => [n.code, n]));

  for (const node of DEFAULT_NODES) {
    const prev = byCode.get(node.code);
    if (!prev) {
      await prisma.vpnNodeStatus.create({ data: node });
    } else if (node.code === "beto-lab" && !prev.host) {
      // Backfill real server telemetry for existing beto-lab node without overriding custom changes
      await prisma.vpnNodeStatus.update({
        where: { code: node.code },
        data: {
          name: node.name,
          protocols: node.protocols,
          host: node.host,
          probePort: node.probePort,
          cpuCores: node.cpuCores,
          cpuLoadPct: node.cpuLoadPct,
          ramTotalMb: node.ramTotalMb,
          ramUsedMb: node.ramUsedMb,
          diskTotalGb: node.diskTotalGb,
          diskUsedGb: node.diskUsedGb,
          rxBytes: node.rxBytes,
          txBytes: node.txBytes,
          uptimeLabel: node.uptimeLabel,
        },
      });
    } else if (node.code === "jkt-exit-01" && !prev.host) {
      await prisma.vpnNodeStatus.update({
        where: { code: node.code },
        data: { host: node.host, probePort: node.probePort, uptimeLabel: node.uptimeLabel },
      });
    }
  }

  const existingCfg = await prisma.platformConfig.findUnique({ where: { id: "default" } });
  if (!existingCfg) {
    await prisma.platformConfig.create({
      data: {
        id: "default",
        trialQuotaGb: env.trialQuotaGb,
        trialDurationDays: env.trialDurationDays,
        resellerCommissionPct: Math.round(env.resellerCommissionRate * 100),
        autoExpireEnabled: true,
        autoProbeEnabled: true,
        probeIntervalSec: 300,
        maintenanceMode: false,
        announcementText: "Split routing aktif untuk aplikasi China & perbankan Indonesia.",
      },
    });
  }

  const snapCount = await prisma.nodeMetricSnapshot.count();
  if (snapCount === 0) {
    await prisma.nodeMetricSnapshot.create({
      data: {
        nodeCode: "beto-lab",
        latencyMs: 26,
        cpuPct: 2.5,
        ramPct: 34.2,
        diskPct: 91.0,
        activeUsers: 1,
        totalTrafficBytes: BigInt("17560919931"),
        health: "healthy",
      },
    });
  }

  if (env.bootstrapAdminHandle && env.bootstrapAdminPassword) {
    const adminHandle = normalizeHandle(env.bootstrapAdminHandle);
    const existingAdmin = await prisma.customerAccount.findUnique({ where: { handle: adminHandle } });
    if (!existingAdmin) {
      await prisma.customerAccount.create({
        data: {
          handle: adminHandle,
          displayName: "AngryVPN Operator",
          passwordHash: await hashPassword(env.bootstrapAdminPassword),
          role: "ADMIN",
        },
      });
    } else if (existingAdmin.role !== "ADMIN") {
      await prisma.customerAccount.update({
        where: { id: existingAdmin.id },
        data: { role: "ADMIN" },
      });
    }
  }
}
