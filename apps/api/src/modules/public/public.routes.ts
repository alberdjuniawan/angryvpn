import type { PrismaClient } from "@prisma/client";
import { Router } from "express";
import QRCode from "qrcode";
import { CACHE_KEYS } from "../../config/cacheKeys";
import { listCatalog } from "../../config/catalog";
import { env } from "../../config/env";
import type { MarzbanGatewayPort } from "../../integrations/marzban.client";
import { asyncHandler } from "../../lib/asyncHandler";
import { notFound } from "../../lib/errors";
import type { CacheService } from "../../lib/redis";
import { serializeNode } from "../../lib/serializers";
import { validateQuery } from "../../middleware/validate";
import { qrQuerySchema, routeQuerySchema } from "./public.schema";
import type { RutePintarEngine } from "./rutePintar.service";

const PRIVATE_SUB_HEADERS: Record<string, string> = {
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Cache-Control": "no-store",
};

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

  async function findSub(token: string) {
    const sub = await prisma.vpnSubscription.findUnique({ where: { subToken: token } });
    if (!sub) throw notFound("Subscription tidak ditemukan");
    const rawLinks = Array.isArray(sub.rawLinks) ? sub.rawLinks.map(String) : [];
    return { sub, rawLinks };
  }

  router.get(
    "/health",
    asyncHandler(async (_req, res) => {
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
    }),
  );

  router.get(
    "/api/plans",
    asyncHandler(async (_req, res) => {
      const cached = await cache.getJson<ReturnType<typeof listCatalog>>(CACHE_KEYS.plans);
      if (cached) {
        return res.json(cached);
      }
      const catalog = listCatalog();
      await cache.setJson(CACHE_KEYS.plans, catalog, 3600);
      return res.json(catalog);
    }),
  );

  router.get(
    "/api/nodes/status",
    asyncHandler(async (_req, res) => {
      let nodes = await cache.getJson<ReturnType<typeof serializeNode>[]>(CACHE_KEYS.nodesStatus);
      if (!nodes) {
        const rows = await prisma.vpnNodeStatus.findMany({
          orderBy: [{ role: "asc" }, { code: "asc" }],
        });
        nodes = rows.map(serializeNode);
        await cache.setJson(CACHE_KEYS.nodesStatus, nodes, 30);
      }
      const panelConnected = await marzban.healthCheck();
      return res.json({
        panel_connected: panelConnected,
        nodes,
      });
    }),
  );

  router.get(
    "/api/routing/check",
    validateQuery(routeQuerySchema),
    asyncHandler(async (req, res) => {
      const target = String(req.query.target);
      const key = CACHE_KEYS.routeCheck(target);
      const cached = await cache.getJson(key);
      if (cached) {
        return res.json(cached);
      }
      const verdict = ruteEngine.inspectTarget(target);
      await cache.setJson(key, verdict, 300);
      return res.json(verdict);
    }),
  );

  router.get(
    "/api/sub/:token/clash.yaml",
    asyncHandler(async (req, res) => {
      const token = String(req.params.token);
      const { rawLinks } = await findSub(token);
      const host = resolveServerHost(rawLinks);
      const yamlText = ruteEngine.renderClashYaml({
        rawLinks,
        serverHost: host,
        publicBaseUrl: env.publicWebUrl,
        token,
      });
      res.set(PRIVATE_SUB_HEADERS).type("text/yaml").send(yamlText);
    }),
  );

  router.get(
    "/api/sub/:token/v2rayng-rules.json",
    asyncHandler(async (req, res) => {
      const { rawLinks } = await findSub(String(req.params.token));
      const host = resolveServerHost(rawLinks);
      res
        .set(PRIVATE_SUB_HEADERS)
        .type("application/json")
        .send(JSON.stringify(ruteEngine.renderV2rayNgRules(host), null, 2));
    }),
  );

  router.get(
    "/api/sub/:token/shadowrocket.conf",
    asyncHandler(async (req, res) => {
      const { rawLinks } = await findSub(String(req.params.token));
      const host = resolveServerHost(rawLinks);
      res.set(PRIVATE_SUB_HEADERS).type("text/plain").send(ruteEngine.renderShadowrocketConf(host));
    }),
  );

  router.get(
    "/api/sub/:token/sub.txt",
    asyncHandler(async (req, res) => {
      const { rawLinks } = await findSub(String(req.params.token));
      res.set(PRIVATE_SUB_HEADERS).type("text/plain").send(ruteEngine.renderSubBase64(rawLinks));
    }),
  );

  router.get(
    "/api/sub/:token/qr.png",
    validateQuery(qrQuerySchema),
    asyncHandler(async (req, res) => {
      const token = String(req.params.token);
      const { rawLinks } = await findSub(token);
      const mode = String(req.query.mode);
      const protocol = req.protocol || "http";
      const hostHeader = req.get("host") || "localhost:8080";
      const base = `${protocol}://${hostHeader}/api/sub/${encodeURIComponent(token)}`;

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
    }),
  );

  return router;
}
