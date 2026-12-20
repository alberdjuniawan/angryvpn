export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080"
).replace(/\/$/, "");

export interface PlanOption {
  tier: "basic" | "reguler";
  tier_label: string;
  duration_months: 1 | 3 | 6 | 12;
  device_count: 1 | 2 | 3;
  quota_per_device_gb: number;
  total_quota_gb: number;
  price_idr: number;
  monthly_effective_idr: number;
}

export interface CatalogResponse {
  tiers: Record<
    "basic" | "reguler",
    {
      label: string;
      quota_per_device_gb: number;
      allowed_devices: number[];
      addon_50gb_idr: number;
      summary: string;
    }
  >;
  trial: {
    quota_gb: number;
    duration_days: number;
    device_count: number;
    price_idr: number;
  };
  options: PlanOption[];
}

export interface NodeStatusItem {
  code: string;
  name: string;
  city: string;
  country: string;
  role: "entry" | "exit";
  protocols: string[];
  route_note: string;
  health: "healthy" | "degraded" | "maintenance";
  baseline_rtt_ms: number;
  probe_latency_ms: number | null;
  is_active: boolean;
  is_commercial_allowed: boolean;
  host?: string | null;
  probe_port?: number | null;
  cpu_cores?: number | null;
  cpu_load_pct?: number | null;
  ram_total_mb?: number | null;
  ram_used_mb?: number | null;
  disk_total_gb?: number | null;
  disk_used_gb?: number | null;
  rx_bytes?: number;
  tx_bytes?: number;
  uptime_label?: string | null;
  updated_at: string;
}

export interface AdminOverviewResponse {
  kpis: {
    total_revenue_idr: number;
    reseller_commissions_idr: number;
    paid_orders: number;
    awaiting_verification_orders: number;
    pending_orders: number;
    cancelled_orders: number;
    total_customers: number;
    active_subscriptions: number;
    trial_subscriptions: number;
    expired_subscriptions: number;
    total_quota_bytes: number;
    total_used_bytes: number;
    online_nodes: number;
    total_nodes: number;
  };
  charts: {
    revenue_by_day: Array<{ label: string; revenue_idr: number; order_count: number }>;
    orders_by_status: Array<{ status: string; label: string; count: number }>;
    quota_by_plan: Array<{ plan: string; accounts: number; quota_gb: number; used_gb: number }>;
    node_snapshots: Array<{
      id: string;
      node_code: string;
      latency_ms: number;
      cpu_pct: number;
      ram_pct: number;
      disk_pct: number;
      active_users: number;
      total_traffic_bytes: number;
      health: string;
      recorded_at: string;
    }>;
  };
  marzban_stats: {
    version: string;
    mem_total: number;
    mem_used: number;
    cpu_cores: number;
    cpu_usage: number;
    total_user: number;
    users_active: number;
    incoming_bandwidth: number;
    outgoing_bandwidth: number;
  } | null;
  nodes: NodeStatusItem[];
  orders: OrderSummary[];
  subscriptions: Array<
    SubscriptionSummary & { customer_handle: string | null; customer_name: string | null }
  >;
  customers: Array<{
    id: string;
    handle: string;
    display_name: string;
    role: "USER" | "RESELLER" | "ADMIN";
    is_reseller: boolean;
    reseller_code: string | null;
    order_count: number;
    subscription_count: number;
    created_at: string;
  }>;
  config: {
    trial_quota_gb: number;
    trial_duration_days: number;
    reseller_commission_pct: number;
    auto_expire_enabled: boolean;
    auto_probe_enabled: boolean;
    probe_interval_sec: number;
    maintenance_mode: boolean;
    announcement_text: string;
    last_automation_run_at: string | null;
    last_automation_summary: string | null;
    updated_at: string;
  };
  audit_logs: Array<{
    id: string;
    actor: string;
    action: string;
    target: string;
    detail: string;
    created_at: string;
  }>;
}

export type AdminCredential =
  | { type: "key"; value: string }
  | { type: "jwt"; value: string };

export interface NodesStatusResponse {
  panel_connected: boolean;
  nodes: NodeStatusItem[];
}

export interface RouteCheckResponse {
  target: string;
  decision: "DIRECT" | "TUNNEL" | "BLACKHOLE";
  matched_rule: string;
  reason: string;
}

export interface SubscriptionSummary {
  id: string;
  marzban_username: string;
  sub_token: string;
  plan_code: string;
  max_devices: number;
  monthly_quota_gb: number;
  total_quota_bytes: number;
  used_bytes: number;
  status: string;
  expires_at: string;
  marzban_sub_url: string | null;
  angry_sub_url: string;
  clash_yaml_url: string;
  v2rayng_rules_url: string;
  shadowrocket_conf_url: string;
  raw_links: string[];
}

export interface OrderSummary {
  id: string;
  order_code: string;
  tier: string;
  duration_months: number;
  device_count: number;
  amount_idr: number;
  payment_method: string;
  payment_reference: string | null;
  reseller_code: string | null;
  reseller_commission_idr: number;
  status: "pending_payment" | "awaiting_verification" | "paid" | "cancelled";
  created_at: string;
  verified_at: string | null;
}

export interface PortalStateResponse {
  customer_id: string;
  display_name: string;
  handle: string;
  role?: "USER" | "RESELLER" | "ADMIN";
  reseller_code: string | null;
  subscriptions: SubscriptionSummary[];
  orders: OrderSummary[];
}

export interface AuthSessionResponse {
  access_token: string;
  refresh_token?: string;
  token_type?: string;
  expires_in?: number;
  user?: {
    id: string;
    handle: string;
    display_name: string;
    role: "USER" | "RESELLER" | "ADMIN";
    reseller_code: string | null;
  };
}

const ACCESS_STORAGE_KEY = "angryvpn_token";
const REFRESH_STORAGE_KEY = "angryvpn_refresh_token";

export function saveSessionTokens(session: { access_token: string; refresh_token?: string }) {
  if (typeof window === "undefined") return;
  localStorage.setItem(ACCESS_STORAGE_KEY, session.access_token);
  if (session.refresh_token) {
    localStorage.setItem(REFRESH_STORAGE_KEY, session.refresh_token);
  }
}

export function clearSessionTokens() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(ACCESS_STORAGE_KEY);
  localStorage.removeItem(REFRESH_STORAGE_KEY);
}

class HttpStatusError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text();
  let parsed: Record<string, unknown> | unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  if (!res.ok) {
    const detail =
      parsed && typeof parsed === "object" && "detail" in parsed
        ? String((parsed as { detail: unknown }).detail)
        : `Request failed (${res.status})`;
    throw new HttpStatusError(res.status, detail);
  }
  return parsed as T;
}

export async function refreshAuthSession(): Promise<AuthSessionResponse | null> {
  if (typeof window === "undefined") return null;
  const rt = localStorage.getItem(REFRESH_STORAGE_KEY);
  if (!rt) return null;
  try {
    const rotated = await apiFetch<AuthSessionResponse>("/api/auth/refresh", {
      method: "POST",
      body: JSON.stringify({ refresh_token: rt }),
    });
    saveSessionTokens(rotated);
    return rotated;
  } catch {
    clearSessionTokens();
    return null;
  }
}

async function apiFetchWithRefresh<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  try {
    return await apiFetch<T>(path, {
      ...init,
      headers: {
        ...(init?.headers ?? {}),
        Authorization: `Bearer ${token}`,
      },
    });
  } catch (err) {
    if (err instanceof HttpStatusError && err.status === 401) {
      const refreshed = await refreshAuthSession();
      if (refreshed?.access_token) {
        return apiFetch<T>(path, {
          ...init,
          headers: {
            ...(init?.headers ?? {}),
            Authorization: `Bearer ${refreshed.access_token}`,
          },
        });
      }
    }
    throw err;
  }
}

export function formatIdr(amount: number): string {
  return `Rp${amount.toLocaleString("id-ID")}`;
}

export function formatBytesToGb(bytes: number): string {
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

export function fetchPlans(): Promise<CatalogResponse> {
  return apiFetch<CatalogResponse>("/api/plans");
}

export function fetchNodesStatus(): Promise<NodesStatusResponse> {
  return apiFetch<NodesStatusResponse>("/api/nodes/status", { cache: "no-store" });
}

export function inspectRouteTarget(target: string): Promise<RouteCheckResponse> {
  return apiFetch<RouteCheckResponse>(`/api/routing/check?target=${encodeURIComponent(target)}`);
}

export async function claimFreeTrial(payload: {
  display_name: string;
  handle: string;
  password: string;
  referral_code?: string;
}): Promise<AuthSessionResponse & { subscription: SubscriptionSummary }> {
  const res = await apiFetch<AuthSessionResponse & { subscription: SubscriptionSummary }>("/api/trials", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  saveSessionTokens(res);
  return res;
}

export async function createOrder(payload: {
  display_name: string;
  handle: string;
  password: string;
  tier: "basic" | "reguler";
  duration_months: 1 | 3 | 6 | 12;
  device_count: 1 | 2 | 3;
  payment_method: "qris_umkm" | "bank_transfer";
  referral_code?: string;
}): Promise<AuthSessionResponse & { order: OrderSummary }> {
  const res = await apiFetch<AuthSessionResponse & { order: OrderSummary }>("/api/orders", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  saveSessionTokens(res);
  return res;
}

export async function loginPortal(handle: string, password: string): Promise<AuthSessionResponse> {
  const res = await apiFetch<AuthSessionResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ handle, password }),
  });
  saveSessionTokens(res);
  return res;
}

export async function logoutPortal(): Promise<void> {
  const rt = typeof window !== "undefined" ? localStorage.getItem(REFRESH_STORAGE_KEY) : null;
  try {
    await apiFetch("/api/auth/logout", {
      method: "POST",
      body: JSON.stringify(rt ? { refresh_token: rt } : {}),
    });
  } catch {
    // clear local session regardless
  } finally {
    clearSessionTokens();
  }
}

export function fetchPortalState(token: string): Promise<PortalStateResponse> {
  return apiFetchWithRefresh("/api/portal/me", token, {
    cache: "no-store",
  });
}

export function submitOrderProof(
  token: string,
  orderCode: string,
  paymentReference: string,
): Promise<OrderSummary> {
  return apiFetchWithRefresh(`/api/orders/${encodeURIComponent(orderCode)}/proof`, token, {
    method: "POST",
    body: JSON.stringify({ payment_reference: paymentReference }),
  });
}

export function createAddonOrder(
  token: string,
  paymentMethod: "qris_umkm" | "bank_transfer",
): Promise<OrderSummary> {
  return apiFetchWithRefresh("/api/orders/addon", token, {
    method: "POST",
    body: JSON.stringify({ payment_method: paymentMethod }),
  });
}

export async function activateReseller(token: string): Promise<{
  reseller_code: string;
  paid_referral_count: number;
  total_commission_idr: number;
  access_token?: string;
  refresh_token?: string;
  role?: string;
}> {
  const res = await apiFetchWithRefresh<{
    reseller_code: string;
    paid_referral_count: number;
    total_commission_idr: number;
    access_token?: string;
    refresh_token?: string;
    role?: string;
  }>("/api/portal/reseller/activate", token, {
    method: "POST",
  });
  if (res.access_token) {
    saveSessionTokens({ access_token: res.access_token, refresh_token: res.refresh_token });
  }
  return res;
}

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
