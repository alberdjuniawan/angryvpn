import type {
  AdminAuditLog,
  NodeMetricSnapshot,
  Order,
  PlatformConfig,
  VpnNodeStatus,
  VpnSubscription,
} from "@prisma/client";

export function serializeSubscription(sub: VpnSubscription) {
  const base = `/api/sub/${sub.subToken}`;
  const rawLinks = Array.isArray(sub.rawLinks) ? sub.rawLinks.map(String) : [];
  return {
    id: sub.id,
    marzban_username: sub.marzbanUsername,
    sub_token: sub.subToken,
    plan_code: sub.planCode,
    max_devices: sub.maxDevices,
    monthly_quota_gb: sub.monthlyQuotaGb,
    total_quota_bytes: Number(sub.totalQuotaBytes),
    used_bytes: Number(sub.usedBytes),
    status: sub.status,
    expires_at: sub.expiresAt.toISOString(),
    marzban_sub_url: sub.marzbanSubUrl,
    angry_sub_url: `${base}/sub.txt`,
    clash_yaml_url: `${base}/clash.yaml`,
    v2rayng_rules_url: `${base}/v2rayng-rules.json`,
    shadowrocket_conf_url: `${base}/shadowrocket.conf`,
    raw_links: rawLinks,
  };
}

export function serializeOrder(order: Order) {
  return {
    id: order.id,
    order_code: order.orderCode,
    tier: order.tier,
    duration_months: order.durationMonths,
    device_count: order.deviceCount,
    amount_idr: order.amountIdr,
    payment_method: order.paymentMethod,
    payment_reference: order.paymentReference,
    reseller_code: order.resellerCode,
    reseller_commission_idr: order.resellerCommissionIdr,
    status: order.status,
    created_at: order.createdAt.toISOString(),
    verified_at: order.verifiedAt ? order.verifiedAt.toISOString() : null,
  };
}

export function serializeNode(node: VpnNodeStatus) {
  const protocols = Array.isArray(node.protocols) ? node.protocols.map(String) : [];
  return {
    code: node.code,
    name: node.name,
    city: node.city,
    country: node.country,
    role: node.role,
    protocols,
    route_note: node.routeNote,
    health: node.health,
    baseline_rtt_ms: node.baselineRttMs,
    probe_latency_ms: node.probeLatencyMs,
    is_active: node.isActive,
    is_commercial_allowed: node.isCommercialAllowed,
    host: node.host,
    probe_port: node.probePort,
    cpu_cores: node.cpuCores,
    cpu_load_pct: node.cpuLoadPct,
    ram_total_mb: node.ramTotalMb,
    ram_used_mb: node.ramUsedMb,
    disk_total_gb: node.diskTotalGb,
    disk_used_gb: node.diskUsedGb,
    rx_bytes: Number(node.rxBytes || 0),
    tx_bytes: Number(node.txBytes || 0),
    uptime_label: node.uptimeLabel,
    updated_at: node.updatedAt.toISOString(),
  };
}

export function serializeSnapshot(s: NodeMetricSnapshot) {
  return {
    id: s.id,
    node_code: s.nodeCode,
    latency_ms: s.latencyMs,
    cpu_pct: s.cpuPct,
    ram_pct: s.ramPct,
    disk_pct: s.diskPct,
    active_users: s.activeUsers,
    total_traffic_bytes: Number(s.totalTrafficBytes),
    health: s.health,
    recorded_at: s.recordedAt.toISOString(),
  };
}

export function serializeConfig(cfg: PlatformConfig) {
  return {
    trial_quota_gb: cfg.trialQuotaGb,
    trial_duration_days: cfg.trialDurationDays,
    reseller_commission_pct: cfg.resellerCommissionPct,
    auto_expire_enabled: cfg.autoExpireEnabled,
    auto_probe_enabled: cfg.autoProbeEnabled,
    probe_interval_sec: cfg.probeIntervalSec,
    maintenance_mode: cfg.maintenanceMode,
    announcement_text: cfg.announcementText,
    last_automation_run_at: cfg.lastAutomationRunAt ? cfg.lastAutomationRunAt.toISOString() : null,
    last_automation_summary: cfg.lastAutomationSummary,
    updated_at: cfg.updatedAt.toISOString(),
  };
}

export function serializeAuditLog(log: AdminAuditLog) {
  return {
    id: log.id,
    actor: log.actor,
    action: log.action,
    target: log.target,
    detail: log.detail,
    created_at: log.createdAt.toISOString(),
  };
}
