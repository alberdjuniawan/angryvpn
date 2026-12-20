"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Activity, Play, Plus, RefreshCw, Server, Settings, Trash2 } from "lucide-react";
import {
  QuotaAndLatencyCharts,
  RevenueBarChart,
  ServerResourceMeters,
} from "@/components/AdminCharts";
import { Footer } from "@/components/Footer";
import { WaveText } from "@/components/MotionPrimitives";
import { Navbar } from "@/components/Navbar";
import {
  approveAdminOrder,
  cancelAdminOrder,
  createAdminNode,
  deleteAdminNode,
  fetchAdminOverview,
  formatBytesToGb,
  formatIdr,
  loginPortal,
  patchAdminConfig,
  patchAdminNodeHealth,
  patchAdminSubscription,
  patchAdminUserRole,
  probeAdminNode,
  runAdminAutomation,
  type AdminCredential,
  type AdminOverviewResponse,
} from "@/lib/api";

type AdminTab = "overview" | "orders" | "servers" | "settings";

export default function AdminPage() {
  const [adminKeyInput, setAdminKeyInput] = useState("");
  const [adminHandleInput, setAdminHandleInput] = useState("");
  const [adminPasswordInput, setAdminPasswordInput] = useState("");
  const [credential, setCredential] = useState<AdminCredential | null>(null);
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Add server form state
  const [newNodeCode, setNewNodeCode] = useState("");
  const [newNodeName, setNewNodeName] = useState("");
  const [newNodeCity, setNewNodeCity] = useState("");
  const [newNodeCountry, setNewNodeCountry] = useState("");
  const [newNodeHost, setNewNodeHost] = useState("");
  const [newNodePort, setNewNodePort] = useState("443");
  const [newNodeRole, setNewNodeRole] = useState<"entry" | "exit">("entry");
  const [newNodeNote, setNewNodeNote] = useState("");

  // Settings form state
  const [cfgDraft, setCfgDraft] = useState<AdminOverviewResponse["config"] | null>(null);

  const loadOverview = useCallback(async (cred: AdminCredential) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminOverview(cred);
      setOverview(data);
      setCfgDraft(data.config);
    } catch (err) {
      sessionStorage.removeItem("angryvpn_admin_cred");
      setCredential(null);
      setOverview(null);
      setError(err instanceof Error ? err.message : "Admin authentication failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const raw = sessionStorage.getItem("angryvpn_admin_cred");
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as AdminCredential;
        setCredential(parsed);
        void loadOverview(parsed);
      } catch {
        sessionStorage.removeItem("angryvpn_admin_cred");
      }
    }
  }, [loadOverview]);

  const onAuthKey = async (e: FormEvent) => {
    e.preventDefault();
    const key = adminKeyInput.trim();
    if (!key) return;
    const cred: AdminCredential = { type: "key", value: key };
    sessionStorage.setItem("angryvpn_admin_cred", JSON.stringify(cred));
    setCredential(cred);
    await loadOverview(cred);
  };

  const onAuthJwt = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const session = await loginPortal(adminHandleInput.trim(), adminPasswordInput);
      const cred: AdminCredential = { type: "jwt", value: session.access_token };
      sessionStorage.setItem("angryvpn_admin_cred", JSON.stringify(cred));
      setCredential(cred);
      await loadOverview(cred);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Operator sign-in failed");
      setLoading(false);
    }
  };

  const onRunAutomation = async () => {
    if (!credential) return;
    setLoading(true);
    setError(null);
    try {
      const res = await runAdminAutomation(credential);
      setNotice(`Automation complete: ${res.summary}`);
      await loadOverview(credential);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Automation sweep failed");
      setLoading(false);
    }
  };

  const onApprove = async (orderCode: string) => {
    if (!credential) return;
    setLoading(true);
    setError(null);
    try {
      const res = await approveAdminOrder(credential, orderCode);
      setNotice(`Order ${orderCode} marked paid. Account ${res.subscription.marzban_username} active.`);
      await loadOverview(credential);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to verify order");
      setLoading(false);
    }
  };

  const onCancel = async (orderCode: string) => {
    if (!credential) return;
    setLoading(true);
    setError(null);
    try {
      await cancelAdminOrder(credential, orderCode);
      setNotice(`Order ${orderCode} cancelled.`);
      await loadOverview(credential);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to cancel order");
      setLoading(false);
    }
  };

  const onSubAction = async (
    subId: string,
    patch: { status?: "active" | "disabled"; add_quota_gb?: number; extend_days?: number },
    label: string,
  ) => {
    if (!credential) return;
    setLoading(true);
    setError(null);
    try {
      await patchAdminSubscription(credential, subId, patch);
      setNotice(`Subscription updated: ${label}`);
      await loadOverview(credential);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update subscription");
      setLoading(false);
    }
  };

  const onRoleChange = async (customerId: string, role: "USER" | "RESELLER" | "ADMIN") => {
    if (!credential) return;
    setLoading(true);
    setError(null);
    try {
      await patchAdminUserRole(credential, customerId, role);
      setNotice(`Customer RBAC role changed to ${role}.`);
      await loadOverview(credential);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to change RBAC role");
      setLoading(false);
    }
  };

  const onToggleHealth = async (code: string, health: "healthy" | "degraded" | "maintenance") => {
    if (!credential) return;
    setLoading(true);
    setError(null);
    try {
      await patchAdminNodeHealth(credential, code, { health });
      setNotice(`Node ${code} health updated to ${health}.`);
      await loadOverview(credential);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update node health");
      setLoading(false);
    }
  };

  const onToggleCommercial = async (code: string, nextVal: boolean) => {
    if (!credential) return;
    setLoading(true);
    setError(null);
    try {
      await patchAdminNodeHealth(credential, code, { is_commercial_allowed: nextVal });
      setNotice(`Node ${code} commercial routing set to ${nextVal ? "enabled" : "disabled"}.`);
      await loadOverview(credential);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to toggle commercial status");
      setLoading(false);
    }
  };

  const onProbeNode = async (code: string) => {
    if (!credential) return;
    setLoading(true);
    setError(null);
    try {
      const res = await probeAdminNode(credential, code);
      setNotice(
        res.reachable
          ? `Probe ${code}: reachable in ${res.latency_ms} ms`
          : `Probe ${code}: unreachable / timeout`,
      );
      await loadOverview(credential);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Node probe failed");
      setLoading(false);
    }
  };

  const onAddNode = async (e: FormEvent) => {
    e.preventDefault();
    if (!credential) return;
    setLoading(true);
    setError(null);
    try {
      await createAdminNode(credential, {
        code: newNodeCode.trim().toLowerCase(),
        name: newNodeName.trim(),
        city: newNodeCity.trim(),
        country: newNodeCountry.trim(),
        role: newNodeRole,
        protocols: ["VLESS-Reality TCP 443"],
        route_note: newNodeNote.trim() || "Added from AngryVPN operator console",
        baseline_rtt_ms: 45,
        is_active: true,
        is_commercial_allowed: true,
        host: newNodeHost.trim() || null,
        probe_port: newNodePort ? Number(newNodePort) : null,
      });
      setNewNodeCode("");
      setNewNodeName("");
      setNewNodeCity("");
      setNewNodeCountry("");
      setNewNodeHost("");
      setNewNodeNote("");
      setNotice("New server gateway added to PostgreSQL.");
      await loadOverview(credential);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create node");
      setLoading(false);
    }
  };

  const onDeleteNode = async (code: string) => {
    if (!credential) return;
    setLoading(true);
    setError(null);
    try {
      await deleteAdminNode(credential, code);
      setNotice(`Node ${code} removed.`);
      await loadOverview(credential);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete node");
      setLoading(false);
    }
  };

  const onSaveConfig = async (e: FormEvent) => {
    e.preventDefault();
    if (!credential || !cfgDraft) return;
    setLoading(true);
    setError(null);
    try {
      await patchAdminConfig(credential, {
        trial_quota_gb: cfgDraft.trial_quota_gb,
        trial_duration_days: cfgDraft.trial_duration_days,
        reseller_commission_pct: cfgDraft.reseller_commission_pct,
        auto_expire_enabled: cfgDraft.auto_expire_enabled,
        auto_probe_enabled: cfgDraft.auto_probe_enabled,
        probe_interval_sec: cfgDraft.probe_interval_sec,
        maintenance_mode: cfgDraft.maintenance_mode,
        announcement_text: cfgDraft.announcement_text,
      });
      setNotice("VPN policy & automation settings saved.");
      await loadOverview(credential);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update settings");
      setLoading(false);
    }
  };

  const kpis = overview?.kpis;

  return (
    <>
      <Navbar />
      <main id="main-content" className="flex-1 px-4 pb-16 pt-10 sm:px-6 sm:pt-12 lg:px-8">
        <div className="section-container space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="fluid-h2 font-semibold text-[#0f172a]">
                <WaveText text="Operator Console · Automation & Telemetry" accentColor="#0037f5" />
              </h1>
              {overview?.config.last_automation_summary && (
                <p className="mt-1.5 font-mono text-xs text-[#475569]">
                  Last automation: {overview.config.last_automation_summary}
                </p>
              )}
            </div>
            {credential && (
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void onRunAutomation()}
                  disabled={loading}
                  className="btn-l2r btn-l2r-crimson inline-flex min-h-11 items-center gap-2 rounded-md px-4 text-xs font-bold sm:text-sm"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Run Sync &amp; Probe Now</span>
                </button>
                <button
                  type="button"
                  onClick={() => void loadOverview(credential)}
                  disabled={loading}
                  className="btn-l2r btn-l2r-subtle inline-flex min-h-11 items-center gap-2 rounded-md px-4 text-xs font-semibold sm:text-sm"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
                  <span>Refresh</span>
                </button>
              </div>
            )}
          </div>

          {error && (
            <p role="alert" className="rounded-md border border-[#0f172a] bg-white px-4 py-3 text-sm font-medium text-[#b91c1c]">
              {error}
            </p>
          )}
          {notice && (
            <p className="rounded-md border border-[#bfdbfe] bg-[#eef2ff] px-4 py-3 text-sm font-medium text-[#0037f5]">
              {notice}
            </p>
          )}

          {!credential ? (
            <div className="grid gap-6 md:grid-cols-2">
              <form onSubmit={onAuthKey} className="cloud-panel space-y-4 p-6 sm:p-7">
                <h2 className="text-lg font-bold text-[#0f172a]">Operator Key Access</h2>
                <p className="text-sm text-[#475569]">
                  Enter <code className="font-mono text-[#0037f5]">ANGRYVPN_ADMIN_API_KEY</code> from environment config.
                </p>
                <div>
                  <label htmlFor="admin-key-input" className="block text-xs font-bold text-[#0f172a]">
                    Operator X-Admin-Key
                  </label>
                  <input
                    id="admin-key-input"
                    type="password"
                    required
                    value={adminKeyInput}
                    onChange={(e) => setAdminKeyInput(e.target.value)}
                    placeholder="Enter ANGRYVPN_ADMIN_API_KEY"
                    className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3.5 font-mono text-sm text-[#0f172a] placeholder:text-[#475569]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="btn-l2r btn-l2r-crimson inline-flex min-h-11 w-full items-center justify-center rounded-md px-5 text-sm font-semibold"
                >
                  Unlock with Operator Key
                </button>
              </form>

              <form onSubmit={onAuthJwt} className="cloud-panel space-y-4 p-6 sm:p-7">
                <h2 className="text-lg font-bold text-[#0f172a]">RBAC Admin Account Sign In</h2>
                <p className="text-sm text-[#475569]">
                  Sign in with any account carrying RBAC role <strong className="font-mono text-[#0037f5]">ADMIN</strong>.
                </p>
                <div>
                  <label htmlFor="admin-handle" className="block text-xs font-bold text-[#0f172a]">
                    WhatsApp / Email
                  </label>
                  <input
                    id="admin-handle"
                    type="text"
                    required
                    value={adminHandleInput}
                    onChange={(e) => setAdminHandleInput(e.target.value)}
                    className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3.5 text-sm text-[#0f172a]"
                  />
                </div>
                <div>
                  <label htmlFor="admin-pass" className="block text-xs font-bold text-[#0f172a]">
                    Password
                  </label>
                  <input
                    id="admin-pass"
                    type="password"
                    required
                    value={adminPasswordInput}
                    onChange={(e) => setAdminPasswordInput(e.target.value)}
                    className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3.5 text-sm text-[#0f172a]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="btn-l2r btn-l2r-sky inline-flex min-h-11 w-full items-center justify-center rounded-md px-5 text-sm font-semibold"
                >
                  Sign In with RBAC Role
                </button>
              </form>
            </div>
          ) : overview && kpis ? (
            <div className="space-y-6">
              {/* Top KPI Strip */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="cloud-panel p-5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                    Total Paid Revenue
                  </p>
                  <p className="tabular-mono mt-2 text-2xl font-extrabold text-[#0f172a]">
                    {formatIdr(kpis.total_revenue_idr)}
                  </p>
                  <p className="mt-1 text-xs text-[#475569]">
                    {kpis.paid_orders} paid · {kpis.awaiting_verification_orders + kpis.pending_orders} open
                  </p>
                </div>

                <div className="cloud-panel p-5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                    Active Subscriptions
                  </p>
                  <p className="tabular-mono mt-2 text-2xl font-extrabold text-[#0037f5]">
                    {kpis.active_subscriptions}{" "}
                    <span className="text-sm font-medium text-[#475569]">
                      / {kpis.total_customers} users
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-[#475569]">
                    {kpis.trial_subscriptions} trials · {kpis.expired_subscriptions} expired/disabled
                  </p>
                </div>

                <div className="cloud-panel p-5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                    Used vs Allocated Quota
                  </p>
                  <p className="tabular-mono mt-2 text-2xl font-extrabold text-[#0f172a]">
                    {formatBytesToGb(kpis.total_used_bytes)}
                  </p>
                  <p className="mt-1 text-xs text-[#475569]">
                    of {formatBytesToGb(kpis.total_quota_bytes)} provisioned
                  </p>
                </div>

                <div className="cloud-panel p-5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
                    Server Gateways Online
                  </p>
                  <p className="tabular-mono mt-2 text-2xl font-extrabold text-[#0f172a]">
                    {kpis.online_nodes} / {kpis.total_nodes}
                  </p>
                  <p className="mt-1 text-xs text-[#475569]">
                    Commission accrual: {formatIdr(kpis.reseller_commissions_idr)}
                  </p>
                </div>
              </div>

              {/* Tab Navigation */}
              <div
                role="tablist"
                aria-label="Operator console sections"
                className="cloud-panel flex flex-wrap gap-2 p-2.5"
              >
                {[
                  { id: "overview", label: "Overview & Charts", icon: Activity },
                  { id: "orders", label: `Orders & Subscriptions (${overview.orders.length})`, icon: RefreshCw },
                  { id: "servers", label: `Servers & beto-lab (${overview.nodes.length})`, icon: Server },
                  { id: "settings", label: "Automation & VPN Policy", icon: Settings },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(tab.id as AdminTab)}
                      className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors sm:text-sm ${
                        active
                          ? "bg-[#0037f5] text-white"
                          : "bg-transparent text-[#334155] hover:bg-[#eef2ff] hover:text-[#0f172a]"
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {activeTab === "overview" && (
                <div className="space-y-6">
                  <div className="grid gap-6 lg:grid-cols-2">
                    <RevenueBarChart
                      data={overview.charts.revenue_by_day}
                      statusBreakdown={overview.charts.orders_by_status}
                    />
                    <QuotaAndLatencyCharts
                      quotaByPlan={overview.charts.quota_by_plan}
                      snapshots={overview.charts.node_snapshots}
                    />
                  </div>

                  <ServerResourceMeters
                    nodes={overview.nodes}
                    marzbanStats={overview.marzban_stats}
                  />

                  <div className="cloud-panel p-5 sm:p-6">
                    <h3 className="text-base font-bold text-[#0f172a] sm:text-lg">
                      Automation &amp; Operator Audit Log
                    </h3>
                    {overview.audit_logs.length === 0 ? (
                      <p className="mt-3 text-sm text-[#64748b]">No audit entries recorded yet.</p>
                    ) : (
                      <div className="mt-4 divide-y divide-[#e2e8f0]">
                        {overview.audit_logs.slice(0, 12).map((log) => (
                          <div
                            key={log.id}
                            className="flex flex-col justify-between gap-1 py-2.5 text-xs sm:flex-row sm:items-center"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded bg-[#eef2ff] px-2 py-0.5 font-mono font-bold text-[#0037f5]">
                                {log.action}
                              </span>
                              <span className="font-mono font-semibold text-[#0f172a]">{log.target}</span>
                              <span className="text-[#475569]">{log.detail}</span>
                            </div>
                            <span className="font-mono text-[11px] text-[#64748b]">
                              {log.actor} · {new Date(log.created_at).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === "orders" && (
                <div className="space-y-8">
                  <section className="space-y-3">
                    <h2 className="text-xl font-bold text-[#0f172a]">
                      Order Queue ({overview.orders.length})
                    </h2>
                    {overview.orders.length === 0 ? (
                      <div className="cloud-panel p-6 text-sm text-[#475569]">No orders yet.</div>
                    ) : (
                      <div className="cloud-panel overflow-x-auto">
                        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                          <thead>
                            <tr className="border-b border-[#e2e8f0] text-xs uppercase text-[#475569]">
                              <th className="px-4 py-3">Order Code</th>
                              <th className="px-4 py-3">Plan</th>
                              <th className="px-4 py-3">Amount</th>
                              <th className="px-4 py-3">Payment Reference</th>
                              <th className="px-4 py-3">Status</th>
                              <th className="px-4 py-3">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#e2e8f0]">
                            {overview.orders.map((ord) => (
                              <tr key={ord.id}>
                                <td className="px-4 py-3 font-mono font-bold text-[#0037f5]">{ord.order_code}</td>
                                <td className="px-4 py-3 text-xs text-[#475569]">
                                  {ord.tier} · {ord.duration_months} mo · {ord.device_count} dev
                                </td>
                                <td className="px-4 py-3 font-mono text-[#0f172a]">{formatIdr(ord.amount_idr)}</td>
                                <td className="px-4 py-3 font-mono text-xs text-[#475569]">
                                  {ord.payment_reference || "-"}
                                </td>
                                <td className="px-4 py-3 font-mono text-xs text-[#0037f5]">{ord.status}</td>
                                <td className="px-4 py-3">
                                  {ord.status !== "paid" && ord.status !== "cancelled" ? (
                                    <div className="flex flex-wrap gap-2">
                                      <button
                                        type="button"
                                        onClick={() => void onApprove(ord.order_code)}
                                        disabled={loading}
                                        className="min-h-9 rounded bg-[#0037f5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1e40af]"
                                      >
                                        Approve Paid
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void onCancel(ord.order_code)}
                                        disabled={loading}
                                        className="min-h-9 rounded border border-[#cbd5e1] bg-[#f8fafc] px-3 py-1.5 text-xs text-[#475569] hover:border-[#0f172a] hover:text-[#0f172a]"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <span className="font-mono text-xs text-[#475569]">Done</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  <section className="space-y-3">
                    <h2 className="text-xl font-bold text-[#0f172a]">
                      VPN Subscriptions ({overview.subscriptions.length})
                    </h2>
                    <div className="cloud-panel overflow-x-auto">
                      <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-[#e2e8f0] text-xs uppercase text-[#475569]">
                            <th className="px-4 py-3">Marzban User</th>
                            <th className="px-4 py-3">Customer</th>
                            <th className="px-4 py-3">Plan</th>
                            <th className="px-4 py-3">Usage</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3">Controls</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#e2e8f0]">
                          {overview.subscriptions.slice(0, 25).map((sub) => (
                            <tr key={sub.id}>
                              <td className="px-4 py-3 font-mono text-xs font-bold text-[#0037f5]">
                                {sub.marzban_username}
                              </td>
                              <td className="px-4 py-3 text-xs text-[#0f172a]">
                                {sub.customer_name || "-"} ({sub.customer_handle || "-"})
                              </td>
                              <td className="px-4 py-3 font-mono text-xs uppercase text-[#475569]">
                                {sub.plan_code}
                              </td>
                              <td className="px-4 py-3 font-mono text-xs text-[#0f172a]">
                                {formatBytesToGb(sub.used_bytes)} / {formatBytesToGb(sub.total_quota_bytes)}
                              </td>
                              <td className="px-4 py-3 font-mono text-xs text-[#0f172a]">{sub.status}</td>
                              <td className="px-4 py-3">
                                <div className="flex flex-wrap gap-1.5">
                                  <button
                                    type="button"
                                    disabled={loading}
                                    onClick={() => void onSubAction(sub.id, { add_quota_gb: 10 }, "+10 GB")}
                                    className="min-h-8 rounded border border-[#cbd5e1] bg-[#f8fafc] px-2.5 text-xs font-semibold text-[#0f172a] hover:border-[#0037f5]"
                                  >
                                    +10 GB
                                  </button>
                                  <button
                                    type="button"
                                    disabled={loading}
                                    onClick={() => void onSubAction(sub.id, { extend_days: 30 }, "+30d")}
                                    className="min-h-8 rounded border border-[#cbd5e1] bg-[#f8fafc] px-2.5 text-xs font-semibold text-[#0f172a] hover:border-[#0037f5]"
                                  >
                                    +30d
                                  </button>
                                  <button
                                    type="button"
                                    disabled={loading}
                                    onClick={() =>
                                      void onSubAction(
                                        sub.id,
                                        { status: sub.status === "disabled" ? "active" : "disabled" },
                                        sub.status === "disabled" ? "reactivated" : "suspended",
                                      )
                                    }
                                    className="min-h-8 rounded bg-[#0f172a] px-2.5 text-xs font-semibold text-white"
                                  >
                                    {sub.status === "disabled" ? "Activate" : "Suspend"}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  <section className="space-y-3">
                    <h2 className="text-xl font-bold text-[#0f172a]">
                      Customers &amp; RBAC Roles ({overview.customers.length})
                    </h2>
                    <div className="cloud-panel overflow-x-auto">
                      <table className="w-full min-w-[700px] border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-[#e2e8f0] text-xs uppercase text-[#475569]">
                            <th className="px-4 py-3">Name</th>
                            <th className="px-4 py-3">Handle</th>
                            <th className="px-4 py-3">Activity</th>
                            <th className="px-4 py-3">RBAC Role</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#e2e8f0]">
                          {overview.customers.slice(0, 25).map((cust) => (
                            <tr key={cust.id}>
                              <td className="px-4 py-3 text-xs font-bold text-[#0f172a]">
                                {cust.display_name}
                              </td>
                              <td className="px-4 py-3 font-mono text-xs text-[#475569]">{cust.handle}</td>
                              <td className="px-4 py-3 font-mono text-xs text-[#475569]">
                                {cust.subscription_count} subs · {cust.order_count} orders
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex gap-1.5">
                                  {(["USER", "RESELLER", "ADMIN"] as const).map((r) => (
                                    <button
                                      key={r}
                                      type="button"
                                      disabled={loading}
                                      onClick={() => void onRoleChange(cust.id, r)}
                                      className={`min-h-8 rounded border px-2.5 font-mono text-[11px] font-semibold ${
                                        cust.role === r
                                          ? "border-[#0037f5] bg-[#0037f5] text-white"
                                          : "border-[#cbd5e1] bg-[#f8fafc] text-[#475569]"
                                      }`}
                                    >
                                      {r}
                                    </button>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </div>
              )}

              {activeTab === "servers" && (
                <div className="space-y-6">
                  <div className="grid gap-4 md:grid-cols-2">
                    {overview.nodes.map((node) => (
                      <div key={node.code} className="cloud-panel flex flex-col justify-between gap-4 p-5">
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="text-base font-bold text-[#0f172a]">{node.name}</p>
                              <p className="font-mono text-xs text-[#475569]">
                                {node.code} · {node.city}, {node.country} ({node.role})
                              </p>
                            </div>
                            <span className="tabular-mono rounded border border-[#bfdbfe] bg-[#eef2ff] px-2.5 py-1 text-xs font-bold text-[#0037f5]">
                              {node.probe_latency_ms ?? node.baseline_rtt_ms} ms
                            </span>
                          </div>

                          <p className="mt-2 text-xs text-[#475569]">{node.route_note}</p>
                          {node.host && (
                            <p className="mt-1 font-mono text-xs text-[#0f172a]">
                              Probe endpoint: {node.host}:{node.probe_port || 443}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e2e8f0] pt-3">
                          <div className="flex flex-wrap gap-1.5">
                            {(["healthy", "degraded", "maintenance"] as const).map((h) => (
                              <button
                                key={h}
                                type="button"
                                disabled={loading}
                                onClick={() => void onToggleHealth(node.code, h)}
                                className={`min-h-8 rounded border px-2.5 font-mono text-[11px] ${
                                  node.health === h
                                    ? "border-[#0037f5] bg-[#0037f5] font-semibold text-white"
                                    : "border-[#cbd5e1] bg-[#f8fafc] text-[#475569]"
                                }`}
                              >
                                {h}
                              </button>
                            ))}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              disabled={loading}
                              onClick={() => void onToggleCommercial(node.code, !node.is_commercial_allowed)}
                              className={`min-h-8 rounded border px-2.5 text-xs font-semibold ${
                                node.is_commercial_allowed
                                  ? "border-[#0f172a] bg-[#0f172a] text-white"
                                  : "border-[#cbd5e1] bg-white text-[#475569]"
                              }`}
                            >
                              {node.is_commercial_allowed ? "Commercial" : "Lab Only"}
                            </button>

                            {node.host && node.probe_port && (
                              <button
                                type="button"
                                disabled={loading}
                                onClick={() => void onProbeNode(node.code)}
                                className="min-h-8 rounded border border-[#0037f5] bg-white px-2.5 text-xs font-bold text-[#0037f5] hover:bg-[#eef2ff]"
                              >
                                Probe TCP
                              </button>
                            )}

                            {!["lax-cmin2", "sg-entry-01", "tyo-entry-01", "jkt-exit-01", "beto-lab"].includes(
                              node.code,
                            ) && (
                              <button
                                type="button"
                                disabled={loading}
                                aria-label={`Delete ${node.code}`}
                                onClick={() => void onDeleteNode(node.code)}
                                className="inline-flex min-h-8 min-w-8 items-center justify-center rounded border border-[#cbd5e1] text-[#b91c1c] hover:bg-[#fef2f2]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Add Server Form */}
                  <form onSubmit={onAddNode} className="cloud-panel space-y-4 p-6">
                    <h3 className="flex items-center gap-2 text-lg font-bold text-[#0f172a]">
                      <Plus className="h-5 w-5 text-[#0037f5]" />
                      <span>Add VPS Gateway Server</span>
                    </h3>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      <input
                        type="text"
                        required
                        placeholder="Code (e.g. hkg-cn2-01)"
                        value={newNodeCode}
                        onChange={(e) => setNewNodeCode(e.target.value)}
                        className="min-h-11 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 font-mono text-sm text-[#0f172a]"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Display Name"
                        value={newNodeName}
                        onChange={(e) => setNewNodeName(e.target.value)}
                        className="min-h-11 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 text-sm text-[#0f172a]"
                      />
                      <input
                        type="text"
                        required
                        placeholder="City"
                        value={newNodeCity}
                        onChange={(e) => setNewNodeCity(e.target.value)}
                        className="min-h-11 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 text-sm text-[#0f172a]"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Country"
                        value={newNodeCountry}
                        onChange={(e) => setNewNodeCountry(e.target.value)}
                        className="min-h-11 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 text-sm text-[#0f172a]"
                      />
                      <input
                        type="text"
                        placeholder="TCP Host / IP (optional)"
                        value={newNodeHost}
                        onChange={(e) => setNewNodeHost(e.target.value)}
                        className="min-h-11 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 font-mono text-sm text-[#0f172a]"
                      />
                      <input
                        type="number"
                        placeholder="TCP Port (443)"
                        value={newNodePort}
                        onChange={(e) => setNewNodePort(e.target.value)}
                        className="min-h-11 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 font-mono text-sm text-[#0f172a]"
                      />
                      <select
                        value={newNodeRole}
                        onChange={(e) => setNewNodeRole(e.target.value as "entry" | "exit")}
                        className="min-h-11 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 text-sm text-[#0f172a]"
                      >
                        <option value="entry">Entry Node (CN Eyeball)</option>
                        <option value="exit">Exit Node (ID Residential)</option>
                      </select>
                      <input
                        type="text"
                        placeholder="Routing Note"
                        value={newNodeNote}
                        onChange={(e) => setNewNodeNote(e.target.value)}
                        className="min-h-11 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 text-sm text-[#0f172a]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="btn-l2r btn-l2r-crimson inline-flex min-h-11 items-center gap-2 rounded-md px-5 text-sm font-bold"
                    >
                      Save Server Node
                    </button>
                  </form>
                </div>
              )}

              {activeTab === "settings" && cfgDraft && (
                <form onSubmit={onSaveConfig} className="cloud-panel space-y-6 p-6 sm:p-7">
                  <div>
                    <h2 className="text-xl font-bold text-[#0f172a]">
                      VPN Policy &amp; Scheduled Automation
                    </h2>
                    <p className="mt-1 text-sm text-[#475569]">
                      Changes persist in PostgreSQL and apply dynamically to trials, reseller payouts, and background workers.
                    </p>
                  </div>

                  <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label htmlFor="cfg-trial-gb" className="block text-xs font-bold text-[#0f172a]">
                        Trial Quota (GB)
                      </label>
                      <input
                        id="cfg-trial-gb"
                        type="number"
                        min={1}
                        max={50}
                        value={cfgDraft.trial_quota_gb}
                        onChange={(e) =>
                          setCfgDraft({ ...cfgDraft, trial_quota_gb: Number(e.target.value) })
                        }
                        className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 font-mono text-sm text-[#0f172a]"
                      />
                    </div>
                    <div>
                      <label htmlFor="cfg-trial-days" className="block text-xs font-bold text-[#0f172a]">
                        Trial Duration (Days)
                      </label>
                      <input
                        id="cfg-trial-days"
                        type="number"
                        min={1}
                        max={90}
                        value={cfgDraft.trial_duration_days}
                        onChange={(e) =>
                          setCfgDraft({ ...cfgDraft, trial_duration_days: Number(e.target.value) })
                        }
                        className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 font-mono text-sm text-[#0f172a]"
                      />
                    </div>
                    <div>
                      <label htmlFor="cfg-comm" className="block text-xs font-bold text-[#0f172a]">
                        Reseller Commission (%)
                      </label>
                      <input
                        id="cfg-comm"
                        type="number"
                        min={0}
                        max={50}
                        value={cfgDraft.reseller_commission_pct}
                        onChange={(e) =>
                          setCfgDraft({ ...cfgDraft, reseller_commission_pct: Number(e.target.value) })
                        }
                        className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 font-mono text-sm text-[#0f172a]"
                      />
                    </div>
                    <div>
                      <label htmlFor="cfg-probe-int" className="block text-xs font-bold text-[#0f172a]">
                        Probe Interval (Sec)
                      </label>
                      <input
                        id="cfg-probe-int"
                        type="number"
                        min={30}
                        max={3600}
                        value={cfgDraft.probe_interval_sec}
                        onChange={(e) =>
                          setCfgDraft({ ...cfgDraft, probe_interval_sec: Number(e.target.value) })
                        }
                        className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 font-mono text-sm text-[#0f172a]"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-3">
                    <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-[#cbd5e1] bg-[#f8fafc] px-4 py-3 text-sm font-semibold text-[#0f172a]">
                      <input
                        type="checkbox"
                        checked={cfgDraft.auto_expire_enabled}
                        onChange={(e) =>
                          setCfgDraft({ ...cfgDraft, auto_expire_enabled: e.target.checked })
                        }
                        className="h-4 w-4 accent-[#0037f5]"
                      />
                      <span>Auto-Expire Overdue Subs</span>
                    </label>
                    <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-[#cbd5e1] bg-[#f8fafc] px-4 py-3 text-sm font-semibold text-[#0f172a]">
                      <input
                        type="checkbox"
                        checked={cfgDraft.auto_probe_enabled}
                        onChange={(e) =>
                          setCfgDraft({ ...cfgDraft, auto_probe_enabled: e.target.checked })
                        }
                        className="h-4 w-4 accent-[#0037f5]"
                      />
                      <span>Auto-Probe TCP Gateways</span>
                    </label>
                    <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-[#cbd5e1] bg-[#f8fafc] px-4 py-3 text-sm font-semibold text-[#0f172a]">
                      <input
                        type="checkbox"
                        checked={cfgDraft.maintenance_mode}
                        onChange={(e) =>
                          setCfgDraft({ ...cfgDraft, maintenance_mode: e.target.checked })
                        }
                        className="h-4 w-4 accent-[#b91c1c]"
                      />
                      <span>Pause New Trial Signups</span>
                    </label>
                  </div>

                  <div>
                    <label htmlFor="cfg-announce" className="block text-xs font-bold text-[#0f172a]">
                      Operator Announcement Note
                    </label>
                    <input
                      id="cfg-announce"
                      type="text"
                      value={cfgDraft.announcement_text}
                      onChange={(e) =>
                        setCfgDraft({ ...cfgDraft, announcement_text: e.target.value })
                      }
                      className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3.5 text-sm text-[#0f172a]"
                    />
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <button
                      type="submit"
                      disabled={loading}
                      className="btn-l2r btn-l2r-crimson inline-flex min-h-11 items-center rounded-md px-6 text-sm font-bold"
                    >
                      Save VPN Policy Settings
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void onRunAutomation()}
                      className="btn-l2r btn-l2r-sky inline-flex min-h-11 items-center gap-2 rounded-md px-5 text-sm font-semibold"
                    >
                      <Play className="h-4 w-4" aria-hidden="true" />
                      <span>Run Sync &amp; Probe Cycle Now</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            <div className="cloud-panel p-8 text-center text-sm text-[#475569]">
              Loading telemetry dashboard...
            </div>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
