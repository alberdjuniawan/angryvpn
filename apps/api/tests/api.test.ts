import yaml from "js-yaml";
import request from "supertest";
import { createApp } from "../src/app";
import { env } from "../src/config/env";
import { MemoryCacheStore } from "../src/lib/redis";
import { createInMemoryPrisma, StubMarzbanGateway } from "./helpers/inMemoryPrisma";

async function createTestHarness() {
  const prisma = await createInMemoryPrisma();
  const cache = new MemoryCacheStore();
  const marzban = new StubMarzbanGateway();
  const { app } = createApp({ prisma, cache, marzban });
  return { app, prisma, cache, marzban };
}

describe("AngryVPN Node.js + Express + Prisma + Redis + RBAC API", () => {
  test("GET /health, /openapi.json, /docs, /api/plans cache, /api/nodes/status cache invalidation, and Rute Pintar", async () => {
    const { app, cache } = await createTestHarness();

    const health = await request(app).get("/health");
    expect(health.status).toBe(200);
    expect(health.body).toEqual({
      status: "ok",
      database: "ok",
      redis: "memory",
      marzban: "ok",
    });

    const openapi = await request(app).get("/openapi.json");
    expect(openapi.status).toBe(200);
    expect(openapi.body.openapi).toBe("3.0.3");
    expect(openapi.body.paths["/api/auth/refresh"]).toBeDefined();

    const docs = await request(app).get("/docs/");
    expect(docs.status).toBe(200);
    expect(docs.text).toContain("swagger-ui");
    expect(docs.text).toContain("AngryVPN API Docs");

    const plans = await request(app).get("/api/plans");
    expect(plans.status).toBe(200);
    expect(plans.body.trial.quota_gb).toBe(1);
    expect(plans.body.options).toHaveLength(16);

    const nodesRes = await request(app).get("/api/nodes/status");
    expect(nodesRes.status).toBe(200);
    const byCode = Object.fromEntries(nodesRes.body.nodes.map((n: any) => [n.code, n.is_commercial_allowed]));
    expect(byCode["lax-cmin2"]).toBe(true);
    expect(byCode["beto-lab"]).toBe(false);

    // Ensure node status was cached and PATCH invalidates cache
    expect(await cache.getJson("angryvpn:nodes:status:v1")).not.toBeNull();
    const patchRes = await request(app)
      .patch("/api/admin/nodes/lax-cmin2")
      .set("X-Admin-Key", env.adminApiKey)
      .send({ health: "degraded", probe_latency_ms: 175 });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.health).toBe("degraded");
    expect(await cache.getJson("angryvpn:nodes:status:v1")).toBeNull();

    const updatedNodes = await request(app).get("/api/nodes/status");
    const updatedLax = updatedNodes.body.nodes.find((n: any) => n.code === "lax-cmin2");
    expect(updatedLax.health).toBe("degraded");
    expect(updatedLax.probe_latency_ms).toBe(175);

    const routingChecks: Array<[string, "DIRECT" | "TUNNEL" | "BLACKHOLE"]> = [
      ["pay.weixin.qq.com", "DIRECT"],
      ["alipay.com", "DIRECT"],
      ["portal.tsinghua.edu.cn", "DIRECT"],
      ["scholar.google.com", "TUNNEL"],
      ["ibank.bca.co.id", "TUNNEL"],
      ["192.168.10.5", "BLACKHOLE"],
      ["smtp.gmail.com:25", "BLACKHOLE"],
      ["magnet:?xt=urn:btih:abc&dn=bittorrent", "BLACKHOLE"],
    ];
    for (const [target, expected] of routingChecks) {
      const check = await request(app).get("/api/routing/check").query({ target });
      expect(check.status).toBe(200);
      expect(check.body.decision).toBe(expected);
    }
  });

  test("Trial claim dedup, subscription profiles (Clash, v2rayNG, Shadowrocket, base64, QR PNG)", async () => {
    const { app, marzban } = await createTestHarness();

    const res = await request(app).post("/api/trials").send({
      display_name: "Budi Santoso",
      handle: "081234567890",
      password: "secret-pass-123",
    });
    expect(res.status).toBe(200);
    expect(res.body.subscription.monthly_quota_gb).toBe(1);
    expect(res.body.access_token).toBeDefined();
    expect(res.body.refresh_token).toBeDefined();
    expect(marzban.users.size).toBe(1);

    const subToken = res.body.subscription.sub_token;

    const dup = await request(app).post("/api/trials").send({
      display_name: "Budi",
      handle: "+6281234567890",
      password: "secret-pass-123",
    });
    expect(dup.status).toBe(409);

    const clash = await request(app).get(`/api/sub/${subToken}/clash.yaml`);
    expect(clash.status).toBe(200);
    expect(clash.headers["x-robots-tag"]).toMatch(/^noindex/);
    const parsedClash = yaml.load(clash.text) as any;
    expect(parsedClash.rules.some((r: string) => r.includes("alipay.com"))).toBe(true);
    expect(parsedClash.proxies[0].type).toBe("vless");

    const v2ng = await request(app).get(`/api/sub/${subToken}/v2rayng-rules.json`);
    expect(v2ng.status).toBe(200);
    expect(JSON.parse(v2ng.text)).toHaveLength(7);

    const sr = await request(app).get(`/api/sub/${subToken}/shadowrocket.conf`);
    expect(sr.status).toBe(200);
    expect(sr.text).toContain("GEOIP,CN,DIRECT");

    const qr = await request(app).get(`/api/sub/${subToken}/qr.png`);
    expect(qr.status).toBe(200);
    expect(qr.body.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))).toBe(true);
  });

  test("JWT + Rotating Refresh Token + Replay Revocation + RBAC (USER vs RESELLER vs ADMIN)", async () => {
    const { app } = await createTestHarness();

    // 1. Register plain USER via trial
    const reg = await request(app).post("/api/trials").send({
      display_name: "Citra",
      handle: "citra@kampus.ac.id",
      password: "password-citra-123",
    });
    expect(reg.status).toBe(200);
    const userAccess = reg.body.access_token as string;
    const userId = reg.body.user.id as string;

    // 2. Check /api/auth/me returns USER role
    const me = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${userAccess}`);
    expect(me.status).toBe(200);
    expect(me.body.role).toBe("USER");

    // 3. RBAC check: plain USER cannot access RESELLER-only stats or ADMIN routes (403)
    const deniedReseller = await request(app)
      .get("/api/portal/reseller/stats")
      .set("Authorization", `Bearer ${userAccess}`);
    expect(deniedReseller.status).toBe(403);

    const deniedAdmin = await request(app)
      .get("/api/admin/orders")
      .set("Authorization", `Bearer ${userAccess}`);
    expect(deniedAdmin.status).toBe(403);

    // 4. Login & Refresh token rotation + reuse detection
    const login = await request(app).post("/api/auth/login").send({
      handle: "citra@kampus.ac.id",
      password: "password-citra-123",
    });
    expect(login.status).toBe(200);
    const rt1 = login.body.refresh_token as string;

    const rotated = await request(app).post("/api/auth/refresh").send({ refresh_token: rt1 });
    expect(rotated.status).toBe(200);
    const rt2 = rotated.body.refresh_token as string;
    expect(rt2).not.toBe(rt1);

    // Reusing old rt1 fails AND revokes rt2 for safety
    const reuse = await request(app).post("/api/auth/refresh").send({ refresh_token: rt1 });
    expect(reuse.status).toBe(401);

    const revokedRt2 = await request(app).post("/api/auth/refresh").send({ refresh_token: rt2 });
    expect(revokedRt2.status).toBe(401);

    // 5. Promote customer to ADMIN via operator X-Admin-Key -> JWT Bearer access unlocks Admin routes!
    const promote = await request(app)
      .patch(`/api/admin/users/${userId}/role`)
      .set("X-Admin-Key", env.adminApiKey)
      .send({ role: "ADMIN" });
    expect(promote.status).toBe(200);
    expect(promote.body.role).toBe("ADMIN");

    const adminLogin = await request(app).post("/api/auth/login").send({
      handle: "citra@kampus.ac.id",
      password: "password-citra-123",
    });
    const adminJwt = adminLogin.body.access_token as string;
    const adminOrders = await request(app)
      .get("/api/admin/orders")
      .set("Authorization", `Bearer ${adminJwt}`);
    expect(adminOrders.status).toBe(200);
  });

  test("Order lifecycle, paid-only 15% reseller commission, RBAC RESELLER promotion, and +50 GB addon", async () => {
    const { app, marzban } = await createTestHarness();

    const rReg = await request(app).post("/api/trials").send({
      display_name: "Rina",
      handle: "rina@student.id",
      password: "pass-word-123",
    });
    expect(rReg.status).toBe(200);
    const rinaJwt = rReg.body.access_token as string;

    // Activate reseller -> promotes role USER -> RESELLER
    const resAct = await request(app)
      .post("/api/portal/reseller/activate")
      .set("Authorization", `Bearer ${rinaJwt}`);
    expect(resAct.status).toBe(200);
    expect(resAct.body.role).toBe("RESELLER");
    const refCode = resAct.body.reseller_code as string;
    const rinaResellerJwt = resAct.body.access_token as string;

    const stats = await request(app)
      .get("/api/portal/reseller/stats")
      .set("Authorization", `Bearer ${rinaResellerJwt}`);
    expect(stats.status).toBe(200);
    expect(stats.body.reseller_code).toBe(refCode);

    // Self referral rejected
    const selfOrder = await request(app).post("/api/orders").send({
      display_name: "Rina",
      handle: "rina@student.id",
      password: "pass-word-123",
      tier: "basic",
      duration_months: 3,
      device_count: 1,
      referral_code: refCode,
    });
    expect(selfOrder.status).toBe(400);

    const buyerOrder = await request(app).post("/api/orders").send({
      display_name: "Dimas",
      handle: "dimas@campus.edu.cn",
      password: "dimas-pass-999",
      tier: "reguler",
      duration_months: 6,
      device_count: 2,
      payment_method: "qris_umkm",
      referral_code: refCode,
    });
    expect(buyerOrder.status).toBe(200);
    const buyerJwt = buyerOrder.body.access_token as string;
    const orderCode = buyerOrder.body.order.order_code as string;
    expect(buyerOrder.body.order.amount_idr).toBe(389_000);
    expect(buyerOrder.body.order.reseller_commission_idr).toBe(0);

    const proof = await request(app)
      .post(`/api/orders/${orderCode}/proof`)
      .set("Authorization", `Bearer ${buyerJwt}`)
      .send({ payment_reference: "QRIS-BRI-998811" });
    expect(proof.status).toBe(200);
    expect(proof.body.status).toBe("awaiting_verification");

    const unauthAdmin = await request(app).post(`/api/admin/orders/${orderCode}/approve`);
    expect(unauthAdmin.status).toBe(403);

    const approved = await request(app)
      .post(`/api/admin/orders/${orderCode}/approve`)
      .set("X-Admin-Key", env.adminApiKey);
    expect(approved.status).toBe(200);
    expect(approved.body.order.status).toBe("paid");
    expect(approved.body.order.reseller_commission_idr).toBe(Math.round(389_000 * 0.15));
    expect(approved.body.subscription.monthly_quota_gb).toBe(80);
    expect(approved.body.subscription.total_quota_bytes).toBe(160 * 1024 ** 3);

    const marzUsername = approved.body.subscription.marzban_username as string;
    expect(marzban.users.get(marzUsername)?.dataLimit).toBe(160 * 1024 ** 3);

    // +50 GB addon
    const addon = await request(app)
      .post("/api/orders/addon")
      .set("Authorization", `Bearer ${buyerJwt}`)
      .send({ payment_method: "bank_transfer" });
    expect(addon.status).toBe(200);
    expect(addon.body.amount_idr).toBe(20_000);

    const addonOk = await request(app)
      .post(`/api/admin/orders/${addon.body.order_code}/approve`)
      .set("X-Admin-Key", env.adminApiKey);
    expect(addonOk.status).toBe(200);
    expect(marzban.users.get(marzUsername)?.dataLimit).toBe(210 * 1024 ** 3);

    // Cannot cancel already-paid order
    const cancelPaid = await request(app)
      .post(`/api/admin/orders/${orderCode}/cancel`)
      .set("X-Admin-Key", env.adminApiKey);
    expect(cancelPaid.status).toBe(400);

    // Unpaid order can be cancelled cleanly
    const cancelableOrder = await request(app).post("/api/orders").send({
      display_name: "Dimas",
      handle: "dimas@campus.edu.cn",
      password: "dimas-pass-999",
      tier: "basic",
      duration_months: 1,
      device_count: 1,
    });
    expect(cancelableOrder.status).toBe(200);
    const cancelled = await request(app)
      .post(`/api/admin/orders/${cancelableOrder.body.order.order_code}/cancel`)
      .set("X-Admin-Key", env.adminApiKey);
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.status).toBe("cancelled");
  });

  test("Trial sliding-window rate limiter blocks 6th request in window", async () => {
    const { app } = await createTestHarness();
    for (let i = 0; i < 5; i += 1) {
      const r = await request(app).post("/api/trials").send({
        display_name: `User ${i}`,
        handle: `u${i}@test.id`,
        password: "password1234",
      });
      expect(r.status).toBe(200);
    }
    const blocked = await request(app).post("/api/trials").send({
      display_name: "User 5",
      handle: "u5@test.id",
      password: "password1234",
    });
    expect(blocked.status).toBe(429);
  });

  test("Admin automation dashboard: overview KPIs, beto-lab initial data, server CRUD, config, sub lifecycle & auto-expire sweep", async () => {
    const { app, prisma, marzban } = await createTestHarness();

    // 1. Seed a normal trial and an overdue subscription to verify auto-expire sweep
    const tRes = await request(app).post("/api/trials").send({
      display_name: "Eko",
      handle: "eko@kampus.cn",
      password: "eko-password-123",
    });
    expect(tRes.status).toBe(200);
    const subId = tRes.body.subscription.id as string;

    // Backdate expiry in DB to trigger auto-expire during automation run
    await prisma.vpnSubscription.update({
      where: { id: subId },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    // 2. Run automation cycle manually via admin endpoint
    const autoRun = await request(app)
      .post("/api/admin/automation/run")
      .set("X-Admin-Key", env.adminApiKey);
    expect(autoRun.status).toBe(200);
    expect(autoRun.body.expired_count).toBe(1);
    expect(autoRun.body.marzban_stats.cpu_cores).toBe(2);

    // 3. Check /api/admin/overview includes beto-lab real initial telemetry, charts, audit logs & updated sub
    const overview = await request(app)
      .get("/api/admin/overview")
      .set("X-Admin-Key", env.adminApiKey);
    expect(overview.status).toBe(200);
    expect(overview.body.kpis.expired_subscriptions).toBe(1);
    expect(overview.body.charts.revenue_by_day).toHaveLength(7);
    expect(overview.body.charts.node_snapshots.length).toBeGreaterThanOrEqual(2);
    const betoNode = overview.body.nodes.find((n: any) => n.code === "beto-lab");
    expect(betoNode.host).toBe("proxy.bccdev.id");
    expect(betoNode.disk_total_gb).toBe(30);
    expect(betoNode.disk_used_gb).toBe(28);
    expect(overview.body.audit_logs.length).toBeGreaterThanOrEqual(1);

    // 4. Subscription control (+10GB quota & reactivate)
    const subPatch = await request(app)
      .patch(`/api/admin/subscriptions/${subId}`)
      .set("X-Admin-Key", env.adminApiKey)
      .send({ status: "active", add_quota_gb: 10, extend_days: 30 });
    expect(subPatch.status).toBe(200);
    expect(subPatch.body.status).toBe("active");
    expect(marzban.users.get(tRes.body.subscription.marzban_username)?.dataLimit).toBe(11 * 1024 ** 3);

    // 5. Dynamic PlatformConfig update changes subsequent trial quota
    const cfgPatch = await request(app)
      .patch("/api/admin/config")
      .set("X-Admin-Key", env.adminApiKey)
      .send({ trial_quota_gb: 2, reseller_commission_pct: 20 });
    expect(cfgPatch.status).toBe(200);
    expect(cfgPatch.body.trial_quota_gb).toBe(2);

    const t2 = await request(app).post("/api/trials").send({
      display_name: "Fajar",
      handle: "fajar@kampus.cn",
      password: "fajar-password-123",
    });
    expect(t2.status).toBe(200);
    expect(t2.body.subscription.monthly_quota_gb).toBe(2);

    // 6. Add & delete custom VPS gateway node
    const createdNode = await request(app)
      .post("/api/admin/nodes")
      .set("X-Admin-Key", env.adminApiKey)
      .send({
        code: "hkg-test-01",
        name: "Hong Kong CN2 Test",
        city: "Hong Kong",
        country: "Hong Kong",
        role: "entry",
        protocols: ["VLESS-Reality TCP 443"],
        route_note: "Low-latency Hong Kong test gateway",
        baseline_rtt_ms: 42,
        host: "hk.example.com",
        probe_port: 443,
      });
    expect(createdNode.status).toBe(201);

    const deletedNode = await request(app)
      .delete("/api/admin/nodes/hkg-test-01")
      .set("X-Admin-Key", env.adminApiKey);
    expect(deletedNode.status).toBe(200);
  });
});
