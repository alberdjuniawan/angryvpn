import { Router } from "express";
import { getPlatformConfig, runAutomationCycle } from "../../jobs/automation.job";
import { asyncHandler } from "../../lib/asyncHandler";
import { serializeConfig, serializeOrder, serializeSubscription } from "../../lib/serializers";
import { type AuthenticatedRequest, requireAdminAccess } from "../../middleware/auth";
import { validateBody } from "../../middleware/validate";
import {
  configPatchSchema,
  nodeCreateSchema,
  nodePatchSchema,
  rolePatchSchema,
  subPatchSchema,
} from "./admin.schema";
import {
  type AdminDeps,
  approveOrder,
  cancelOrder,
  createNode,
  deleteNode,
  getAdminOverview,
  probeNode,
  updateCustomerRole,
  updateNode,
  updatePlatformConfig,
  updateSubscription,
} from "./admin.service";

function getActor(req: AuthenticatedRequest): string {
  return req.customer?.handle || "operator-key";
}

export function createAdminRouter(deps: AdminDeps): Router {
  const router = Router();
  const { prisma, cache, marzban } = deps;

  router.use(requireAdminAccess(prisma));

  router.get(
    "/overview",
    asyncHandler(async (_req, res) => {
      res.json(await getAdminOverview(deps));
    }),
  );

  router.get(
    "/orders",
    asyncHandler(async (_req, res) => {
      const orders = await prisma.order.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
      res.json(orders.map(serializeOrder));
    }),
  );

  router.post(
    "/orders/:orderCode/approve",
    asyncHandler<AuthenticatedRequest>(async (req, res) => {
      res.json(await approveOrder(deps, String(req.params.orderCode), getActor(req)));
    }),
  );

  router.post(
    "/orders/:orderCode/cancel",
    asyncHandler<AuthenticatedRequest>(async (req, res) => {
      res.json(await cancelOrder(prisma, String(req.params.orderCode), getActor(req)));
    }),
  );

  router.get(
    "/subscriptions",
    asyncHandler(async (_req, res) => {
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
    }),
  );

  router.patch(
    "/subscriptions/:subId",
    validateBody(subPatchSchema),
    asyncHandler<AuthenticatedRequest>(async (req, res) => {
      res.json(await updateSubscription(deps, String(req.params.subId), req.body, getActor(req)));
    }),
  );

  router.get(
    "/customers",
    asyncHandler(async (_req, res) => {
      const customers = await prisma.customerAccount.findMany({
        orderBy: { createdAt: "desc" },
        take: 100,
        include: { _count: { select: { orders: true, subscriptions: true } } },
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
    }),
  );

  router.post(
    "/nodes",
    validateBody(nodeCreateSchema),
    asyncHandler<AuthenticatedRequest>(async (req, res) => {
      res.status(201).json(await createNode(deps, req.body, getActor(req)));
    }),
  );

  router.patch(
    "/nodes/:nodeCode",
    validateBody(nodePatchSchema),
    asyncHandler<AuthenticatedRequest>(async (req, res) => {
      res.json(await updateNode(deps, String(req.params.nodeCode), req.body, getActor(req)));
    }),
  );

  router.delete(
    "/nodes/:nodeCode",
    asyncHandler<AuthenticatedRequest>(async (req, res) => {
      res.json(await deleteNode(deps, String(req.params.nodeCode), getActor(req)));
    }),
  );

  router.post(
    "/nodes/:nodeCode/probe",
    asyncHandler<AuthenticatedRequest>(async (req, res) => {
      res.json(await probeNode(deps, String(req.params.nodeCode), getActor(req)));
    }),
  );

  router.get(
    "/config",
    asyncHandler(async (_req, res) => {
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
    }),
  );

  router.patch(
    "/config",
    validateBody(configPatchSchema),
    asyncHandler<AuthenticatedRequest>(async (req, res) => {
      res.json(await updatePlatformConfig(deps, req.body, getActor(req)));
    }),
  );

  router.post(
    "/automation/run",
    asyncHandler<AuthenticatedRequest>(async (req, res) => {
      res.json(await runAutomationCycle({ prisma, cache, marzban, actor: getActor(req) }));
    }),
  );

  router.patch(
    "/users/:customerId/role",
    validateBody(rolePatchSchema),
    asyncHandler<AuthenticatedRequest>(async (req, res) => {
      res.json(await updateCustomerRole(prisma, String(req.params.customerId), req.body.role, getActor(req)));
    }),
  );

  return router;
}
