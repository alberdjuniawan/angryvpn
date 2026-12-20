import { Router } from "express";
import QRCode from "qrcode";
import { z } from "zod";
import { listCatalog } from "../catalog";
import { env } from "../config/env";
import type { PrismaClient } from "@prisma/client";
import { notFound } from "../lib/errors";
import type { CacheService } from "../lib/redis";
import type { MarzbanGatewayPort } from "../services/marzban";
import type { RutePintarEngine } from "../services/rutePintar";
import { serializeNode } from "../services/serializers";

export const NODES_CACHE_KEY = "angryvpn:nodes:status:v1";
const PLANS_CACHE_KEY = "angryvpn:plans:v1";

const PRIVATE_SUB_HEADERS: Record<string, string> = {
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Cache-Control": "no-store",
};

const routeQuerySchema = z.object({
  target: z.string().trim().min(1, "target wajib diisi").max(255),
});

const qrQuerySchema = z.object({
  mode: z.enum(["clash", "v2rayng", "sub", "first_link"]).default("clash"),
});

function resolveServerHost(rawLinks: string[]): string {
  for (const link of rawLinks) {
    try {
      const parsed = new URL(link);
      if (parsed.hostname) return parsed.hostname;
    } catch {
      // skip invalid URL
    }
  }
  try {
    return new URL(env.marzbanSubBaseUrl).hostname || "localhost";
  } catch {
    return "localhost";
  }
}

export function createPublicRouter(deps: {
  prisma: PrismaClient;
  cache: CacheService;
  marzban: MarzbanGatewayPort;
  ruteEngine: RutePintarEngine;
}): Router {
  const router = Router();
  const { prisma, cache, marzban, ruteEngine } = deps;

  router.get("/health", async (_req, res, next) => {
    try {
      const [dbOk, redisStatus, marzbanOk] = await Promise.all([
        prisma.$queryRaw`SELECT 1`.then(() => true).catch(() => false),
        cache.healthCheck(),
        marzban.healthCheck(),
      ]);

      res.json({
        status: dbOk ? "ok" : "degraded",
        database: dbOk ? "ok" : "error",
        redis: redisStatus,
        marzban: marzbanOk ? "ok" : "unreachable",
      });
    } catch (err) {
      next(err);
    }
  });

  router.get("/api/plans", async (_req, res, next) => {
    try {
      const cached = await cache.getJson<ReturnType<typeof listCatalog>>(PLANS_CACHE_KEY);
      if (cached) {
        return res.json(cached);
      }
      const catalog = listCatalog();
      await cache.setJson(PLANS_CACHE_KEY, catalog, 3600);
      return res.json(catalog);
    } catch (err) {
      return next(err);
    }
  });

  router.get("/api/nodes/status", async (_req, res, next) => {
    try {
      let nodes = await cache.getJson<ReturnType<typeof serializeNode>[]>(NODES_CACHE_KEY);
      if (!nodes) {
        const rows = await prisma.vpnNodeStatus.findMany({
          orderBy: [{ role: "asc" }, { code: "asc" }],
        });
        nodes = rows.map(serializeNode);
        await cache.setJson(NODES_CACHE_KEY, nodes, 30);
      }
      const panelConnected = await marzban.healthCheck();
      return res.json({
        panel_connected: panelConnected,
        nodes,
      });
    } catch (err) {
      return next(err);
    }
  });

  router.get("/api/routing/check", async (req, res, next) => {
    try {
      const { target } = routeQuerySchema.parse(req.query);
      const cacheKey = `angryvpn:route:${target.toLowerCase()}`;
      const cached = await cache.getJson(cacheKey);
      if (cached) {
        return res.json(cached);
      }
      const verdict = ruteEngine.inspectTarget(target);
      await cache.setJson(cacheKey, verdict, 300);
      return res.json(verdict);
    } catch (err) {
      return next(err);
    }
  });

  async function findSub(token: string) {
    const sub = await prisma.vpnSubscription.findUnique({ where: { subToken: token } });
    if (!sub) throw notFound("Subscription tidak ditemukan");
    const rawLinks = Array.isArray(sub.rawLinks) ? sub.rawLinks.map(String) : [];
    return { sub, rawLinks };
  }

  router.get("/api/sub/:token/clash.yaml", async (req, res, next) => {
    try {
      const { rawLinks } = await findSub(req.params.token);
      const host = resolveServerHost(rawLinks);
      const yamlText = ruteEngine.renderClashYaml({
        rawLinks,
        serverHost: host,
        publicBaseUrl: env.publicWebUrl,
        token: req.params.token,
      });
      res.set(PRIVATE_SUB_HEADERS).type("text/yaml").send(yamlText);
    } catch (err) {
      next(err);
    }
  });

  router.get("/api/sub/:token/v2rayng-rules.json", async (req, res, next) => {
    try {
      const { rawLinks } = await findSub(req.params.token);
      const host = resolveServerHost(rawLinks);
      res
        .set(PRIVATE_SUB_HEADERS)
        .type("application/json")
        .send(JSON.stringify(ruteEngine.renderV2rayNgRules(host), null, 2));
    } catch (err) {
      next(err);
    }
  });

  router.get("/api/sub/:token/shadowrocket.conf", async (req, res, next) => {
    try {
      const { rawLinks } = await findSub(req.params.token);
      const host = resolveServerHost(rawLinks);
      res.set(PRIVATE_SUB_HEADERS).type("text/plain").send(ruteEngine.renderShadowrocketConf(host));
    } catch (err) {
      next(err);
    }
  });

  router.get("/api/sub/:token/sub.txt", async (req, res, next) => {
    try {
      const { rawLinks } = await findSub(req.params.token);
      res.set(PRIVATE_SUB_HEADERS).type("text/plain").send(ruteEngine.renderSubBase64(rawLinks));
    } catch (err) {
      next(err);
    }
  });

  router.get("/api/sub/:token/qr.png", async (req, res, next) => {
    try {
      const { rawLinks } = await findSub(req.params.token);
      const { mode } = qrQuerySchema.parse(req.query);
      const protocol = req.protocol || "http";
      const hostHeader = req.get("host") || "localhost:8080";
      const base = `${protocol}://${hostHeader}/api/sub/${encodeURIComponent(req.params.token)}`;

      let qrPayload = `${base}/clash.yaml`;
      if (mode === "first_link" && rawLinks.length > 0) {
        qrPayload = rawLinks[0];
      } else if (mode === "v2rayng") {
        qrPayload = `${base}/v2rayng-rules.json`;
      } else if (mode === "sub") {
        qrPayload = `${base}/sub.txt`;
      }

      const png = await QRCode.toBuffer(qrPayload, { type: "png", margin: 2, scale: 8 });
      res.set(PRIVATE_SUB_HEADERS).type("image/png").send(png);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
