import type { PrismaClient } from "@prisma/client";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import { env } from "./config/env";
import { prisma as defaultPrisma } from "./db/prisma";
import { buildOpenApiSpec } from "./docs/openapi";
import { MarzbanGateway, type MarzbanGatewayPort } from "./integrations/marzban.client";
import { type CacheService, createCacheStore } from "./lib/redis";
import { errorHandler } from "./middleware/errorHandler";
import { createAdminRouter } from "./modules/admin/admin.routes";
import { createAuthRouter } from "./modules/auth/auth.routes";
import { createPortalRouter } from "./modules/portal/portal.routes";
import { createPublicRouter } from "./modules/public/public.routes";
import { RutePintarEngine } from "./modules/public/rutePintar.service";

export interface AppDependencies {
  prisma?: PrismaClient;
  cache?: CacheService;
  marzban?: MarzbanGatewayPort;
  ruteEngine?: RutePintarEngine;
}

export function createApp(deps?: AppDependencies) {
  const prisma = deps?.prisma || defaultPrisma;
  const cache = deps?.cache || createCacheStore();
  const marzban = deps?.marzban || new MarzbanGateway();
  const ruteEngine = deps?.ruteEngine || new RutePintarEngine();

  const app = express();
  app.set("trust proxy", 1);

  app.use(
    helmet({
      // Allow Swagger UI inline assets cleanly without breaking cross-origin dev preview
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );

  app.use(
    cors({
      origin: env.corsOrigins,
      credentials: true,
    }),
  );

  app.use(express.json({ limit: "256kb" }));
  app.use(cookieParser());

  const openApiSpec = buildOpenApiSpec();
  app.get("/openapi.json", (_req, res) => {
    res.json(openApiSpec);
  });
  app.use("/docs", swaggerUi.serve, swaggerUi.setup(openApiSpec, { customSiteTitle: "AngryVPN API Docs" }));

  app.use(createPublicRouter({ prisma, cache, marzban, ruteEngine }));
  app.use("/api/auth", createAuthRouter({ prisma, cache }));
  app.use("/api", createPortalRouter({ prisma, cache, marzban }));
  app.use("/api/admin", createAdminRouter({ prisma, cache, marzban }));

  app.use(errorHandler);

  return { app, prisma, cache, marzban, ruteEngine };
}
