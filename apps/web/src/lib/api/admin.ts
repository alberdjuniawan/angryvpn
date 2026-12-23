import { apiFetch } from "./client";
import type {
  AdminCredential,
  AdminOverviewResponse,
  NodeStatusItem,
  OrderSummary,
  SubscriptionSummary,
} from "./types";

function adminHeaders(cred: AdminCredential | string): Record<string, string> {
  if (typeof cred === "string") {
    return { "X-Admin-Key": cred };
  }
  return cred.type === "jwt" ? { Authorization: `Bearer ${cred.value}` } : { "X-Admin-Key": cred.value };
}

export function fetchAdminOverview(cred: AdminCredential | string): Promise<AdminOverviewResponse> {
  return apiFetch("/api/admin/overview", {
    headers: adminHeaders(cred),
    cache: "no-store",
  });
}

export function runAdminAutomation(cred: AdminCredential | string): Promise<{
  expired_count: number;
  synced_subs: number;
  probed_nodes: number;
  ran_at: string;
  summary: string;
}> {
  return apiFetch("/api/admin/automation/run", {
    method: "POST",
    headers: adminHeaders(cred),
  });
}

export function fetchAdminOrders(cred: AdminCredential | string): Promise<OrderSummary[]> {
  return apiFetch("/api/admin/orders", {
    headers: adminHeaders(cred),
    cache: "no-store",
  });
}

export function approveAdminOrder(
  cred: AdminCredential | string,
  orderCode: string,
): Promise<{ order: OrderSummary; subscription: SubscriptionSummary }> {
  return apiFetch(`/api/admin/orders/${encodeURIComponent(orderCode)}/approve`, {
    method: "POST",
    headers: adminHeaders(cred),
  });
}

export function cancelAdminOrder(cred: AdminCredential | string, orderCode: string): Promise<OrderSummary> {
  return apiFetch(`/api/admin/orders/${encodeURIComponent(orderCode)}/cancel`, {
    method: "POST",
    headers: adminHeaders(cred),
  });
}

export function createAdminNode(
  cred: AdminCredential | string,
  payload: {
    code: string;
    name: string;
    city: string;
    country: string;
    role: "entry" | "exit";
    protocols: string[];
    route_note: string;
    baseline_rtt_ms: number;
    is_active: boolean;
    is_commercial_allowed: boolean;
    host?: string | null;
    probe_port?: number | null;
  },
): Promise<NodeStatusItem> {
  return apiFetch("/api/admin/nodes", {
    method: "POST",
    headers: adminHeaders(cred),
    body: JSON.stringify(payload),
  });
}

export function patchAdminNodeHealth(
  cred: AdminCredential | string,
  nodeCode: string,
  patch:
    | "healthy"
    | "degraded"
    | "maintenance"
    | Partial<{
        health: "healthy" | "degraded" | "maintenance";
        probe_latency_ms: number | null;
        is_active: boolean;
        is_commercial_allowed: boolean;
        host: string | null;
        probe_port: number | null;
      }>,
  probeLatencyMs?: number,
): Promise<NodeStatusItem> {
  const body =
    typeof patch === "string"
      ? { health: patch, probe_latency_ms: probeLatencyMs ?? null }
      : patch;
  return apiFetch(`/api/admin/nodes/${encodeURIComponent(nodeCode)}`, {
    method: "PATCH",
    headers: adminHeaders(cred),
    body: JSON.stringify(body),
  });
}

export function deleteAdminNode(cred: AdminCredential | string, nodeCode: string): Promise<{ ok: boolean }> {
  return apiFetch(`/api/admin/nodes/${encodeURIComponent(nodeCode)}`, {
    method: "DELETE",
    headers: adminHeaders(cred),
  });
}

export function probeAdminNode(
  cred: AdminCredential | string,
  nodeCode: string,
): Promise<{ reachable: boolean; latency_ms: number | null; node: NodeStatusItem }> {
  return apiFetch(`/api/admin/nodes/${encodeURIComponent(nodeCode)}/probe`, {
    method: "POST",
    headers: adminHeaders(cred),
  });
}

export function patchAdminSubscription(
  cred: AdminCredential | string,
  subId: string,
  patch: {
    status?: "active" | "disabled" | "expired";
    add_quota_gb?: number;
    extend_days?: number;
  },
): Promise<SubscriptionSummary> {
  return apiFetch(`/api/admin/subscriptions/${encodeURIComponent(subId)}`, {
    method: "PATCH",
    headers: adminHeaders(cred),
    body: JSON.stringify(patch),
  });
}

export function patchAdminUserRole(
  cred: AdminCredential | string,
  customerId: string,
  role: "USER" | "RESELLER" | "ADMIN",
): Promise<{ id: string; role: string }> {
  return apiFetch(`/api/admin/users/${encodeURIComponent(customerId)}/role`, {
    method: "PATCH",
    headers: adminHeaders(cred),
    body: JSON.stringify({ role }),
  });
}

export function patchAdminConfig(
  cred: AdminCredential | string,
  patch: Partial<{
    trial_quota_gb: number;
    trial_duration_days: number;
    reseller_commission_pct: number;
    auto_expire_enabled: boolean;
    auto_probe_enabled: boolean;
    probe_interval_sec: number;
    maintenance_mode: boolean;
    announcement_text: string;
  }>,
): Promise<AdminOverviewResponse["config"]> {
  return apiFetch("/api/admin/config", {
    method: "PATCH",
    headers: adminHeaders(cred),
    body: JSON.stringify(patch),
  });
}
