import type { PrismaClient } from "@prisma/client";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import { env } from "./config/env";
import { buildOpenApiSpec } from "./docs/openapi";
import { prisma as defaultPrisma } from "./lib/prisma";
import { type CacheService, createCacheStore } from "./lib/redis";
import { errorHandler } from "./middleware/errorHandler";
import { createAdminRouter } from "./routes/admin";
import { createAuthRouter } from "./routes/auth";
import { createPortalRouter } from "./routes/portal";
import { createPublicRouter } from "./routes/public";
import { MarzbanGateway, type MarzbanGatewayPort } from "./services/marzban";
import { RutePintarEngine } from "./services/rutePintar";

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
