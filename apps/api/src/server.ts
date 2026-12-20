import { createApp } from "./app";
import { env } from "./config/env";
import { runAutomationCycle } from "./services/automation";
import { seedDefaultData } from "./services/seed";

async function bootstrap() {
  const { app, prisma, cache, marzban } = createApp();

  await prisma.$connect();
  await seedDefaultData(prisma);

  const server = app.listen(env.port, "0.0.0.0", () => {
    console.log(`[angryvpn-api] Express TS server listening on 0.0.0.0:${env.port}`);
    console.log(`[angryvpn-api] OpenAPI docs at http://localhost:${env.port}/docs`);
  });

  // Run initial background sync & probe shortly after startup, then periodically
  const startupTimer = setTimeout(() => {
    void runAutomationCycle({ prisma, cache, marzban, actor: "startup-probe" }).catch(() => undefined);
  }, 5000);

  const intervalTimer = setInterval(() => {
    void runAutomationCycle({ prisma, cache, marzban, actor: "scheduled-sweep" }).catch(() => undefined);
  }, 5 * 60 * 1000);

  const shutdown = async () => {
    clearTimeout(startupTimer);
    clearInterval(intervalTimer);
    server.close(async () => {
      await cache.close();
      await prisma.$disconnect();
      process.exit(0);
    });
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

bootstrap().catch((err) => {
  console.error("[angryvpn-api] Failed to start server:", err);
  process.exit(1);
});
