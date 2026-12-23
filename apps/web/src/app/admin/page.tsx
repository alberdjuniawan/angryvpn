"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Activity, Play, RefreshCw, Server, Settings } from "lucide-react";
import { AdminAuthGate } from "@/components/admin/AdminAuthGate";
import { AdminKpiGrid } from "@/components/admin/AdminKpiGrid";
import { AdminOrdersTab } from "@/components/admin/AdminOrdersTab";
import { AdminOverviewTab } from "@/components/admin/AdminOverviewTab";
import { AdminPolicyTab } from "@/components/admin/AdminPolicyTab";
import { AdminServersTab, type NewNodePayload } from "@/components/admin/AdminServersTab";
import { Footer } from "@/components/shared/Footer";
import { WaveText } from "@/components/shared/MotionPrimitives";
import { Navbar } from "@/components/shared/Navbar";
import {
  approveAdminOrder,
  cancelAdminOrder,
  createAdminNode,
  deleteAdminNode,
  fetchAdminOverview,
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
  const [cfgDraft, setCfgDraft] = useState<AdminOverviewResponse["config"] | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as AdminCredential;
      setCredential(parsed);
      void loadOverview(parsed);
    } catch {
      sessionStorage.removeItem("angryvpn_admin_cred");
    }
  }, [loadOverview]);

  const runAction = async (fn: (cred: AdminCredential) => Promise<string>) => {
    if (!credential) return false;
    setLoading(true);
    setError(null);
    try {
      const message = await fn(credential);
      setNotice(message);
      await loadOverview(credential);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
      setLoading(false);
      return false;
    }
  };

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

  const onAddNode = async (payload: NewNodePayload) =>
    runAction(async (cred) => {
      await createAdminNode(cred, {
        ...payload,
        protocols: ["VLESS-Reality TCP 443"],
        baseline_rtt_ms: 45,
        is_active: true,
        is_commercial_allowed: true,
      });
      return "New server gateway added to PostgreSQL.";
    });

  const onSaveConfig = async (e: FormEvent) => {
    e.preventDefault();
    if (!cfgDraft) return;
    await runAction(async (cred) => {
      await patchAdminConfig(cred, {
        trial_quota_gb: cfgDraft.trial_quota_gb,
        trial_duration_days: cfgDraft.trial_duration_days,
        reseller_commission_pct: cfgDraft.reseller_commission_pct,
        auto_expire_enabled: cfgDraft.auto_expire_enabled,
        auto_probe_enabled: cfgDraft.auto_probe_enabled,
        probe_interval_sec: cfgDraft.probe_interval_sec,
        maintenance_mode: cfgDraft.maintenance_mode,
        announcement_text: cfgDraft.announcement_text,
      });
      return "VPN policy & automation settings saved.";
    });
  };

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
                  onClick={() =>
                    void runAction(async (cred) => {
                      const res = await runAdminAutomation(cred);
                      return `Automation complete: ${res.summary}`;
                    })
                  }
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
            <AdminAuthGate
              adminKeyInput={adminKeyInput}
              adminHandleInput={adminHandleInput}
              adminPasswordInput={adminPasswordInput}
              loading={loading}
              onKeyChange={setAdminKeyInput}
              onHandleChange={setAdminHandleInput}
              onPasswordChange={setAdminPasswordInput}
              onSubmitKey={onAuthKey}
              onSubmitJwt={onAuthJwt}
            />
          ) : overview ? (
            <div className="space-y-6">
              <AdminKpiGrid kpis={overview.kpis} />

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

              {activeTab === "overview" && <AdminOverviewTab overview={overview} />}

              {activeTab === "orders" && (
                <AdminOrdersTab
                  overview={overview}
                  loading={loading}
                  onApprove={(code) =>
                    void runAction(async (cred) => {
                      const res = await approveAdminOrder(cred, code);
                      return `Order ${code} marked paid. Account ${res.subscription.marzban_username} active.`;
                    })
                  }
                  onCancel={(code) =>
                    void runAction(async (cred) => {
                      await cancelAdminOrder(cred, code);
                      return `Order ${code} cancelled.`;
                    })
                  }
                  onSubAction={(subId, patch, label) =>
                    void runAction(async (cred) => {
                      await patchAdminSubscription(cred, subId, patch);
                      return `Subscription updated: ${label}`;
                    })
                  }
                  onRoleChange={(customerId, role) =>
                    void runAction(async (cred) => {
                      await patchAdminUserRole(cred, customerId, role);
                      return `Customer RBAC role changed to ${role}.`;
                    })
                  }
                />
              )}

              {activeTab === "servers" && (
                <AdminServersTab
                  nodes={overview.nodes}
                  loading={loading}
                  onToggleHealth={(code, health) =>
                    void runAction(async (cred) => {
                      await patchAdminNodeHealth(cred, code, { health });
                      return `Node ${code} health updated to ${health}.`;
                    })
                  }
                  onToggleCommercial={(code, nextVal) =>
                    void runAction(async (cred) => {
                      await patchAdminNodeHealth(cred, code, { is_commercial_allowed: nextVal });
                      return `Node ${code} commercial routing set to ${nextVal ? "enabled" : "disabled"}.`;
                    })
                  }
                  onProbeNode={(code) =>
                    void runAction(async (cred) => {
                      const res = await probeAdminNode(cred, code);
                      return res.reachable
                        ? `Probe ${code}: reachable in ${res.latency_ms} ms`
                        : `Probe ${code}: unreachable / timeout`;
                    })
                  }
                  onDeleteNode={(code) =>
                    void runAction(async (cred) => {
                      await deleteAdminNode(cred, code);
                      return `Node ${code} removed.`;
                    })
                  }
                  onAddNode={onAddNode}
                />
              )}

              {activeTab === "settings" && cfgDraft && (
                <AdminPolicyTab
                  cfgDraft={cfgDraft}
                  loading={loading}
                  onChange={setCfgDraft}
                  onSubmit={onSaveConfig}
                  onRunAutomation={() =>
                    void runAction(async (cred) => {
                      const res = await runAdminAutomation(cred);
                      return `Automation complete: ${res.summary}`;
                    })
                  }
                />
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
