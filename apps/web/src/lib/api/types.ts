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
