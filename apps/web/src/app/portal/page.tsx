"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Check, Copy, LogOut, Plus, RefreshCw } from "lucide-react";
import { Footer } from "@/components/Footer";
import { WaveText } from "@/components/MotionPrimitives";
import { Navbar } from "@/components/Navbar";
import { useCopyFeedback } from "@/components/TrialAndOrderModals";
import {
  activateReseller,
  API_BASE_URL,
  clearSessionTokens,
  createAddonOrder,
  fetchPortalState,
  formatBytesToGb,
  formatIdr,
  loginPortal,
  logoutPortal,
  saveSessionTokens,
  submitOrderProof,
  type PortalStateResponse,
} from "@/lib/api";

export default function PortalPage() {
  const [token, setToken] = useState<string | null>(null);
  const [handle, setHandle] = useState("");
  const [password, setPassword] = useState("");
  const [portal, setPortal] = useState<PortalStateResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [qrMode, setQrMode] = useState<"clash" | "v2rayng" | "sub" | "first_link">("clash");
  const [proofMap, setProofMap] = useState<Record<string, string>>({});
  const [resellerStats, setResellerStats] = useState<{
    reseller_code: string;
    paid_referral_count: number;
    total_commission_idr: number;
  } | null>(null);

  const { copiedKey, copy } = useCopyFeedback();

  const loadPortal = useCallback(async (jwt: string) => {
    setLoading(true);
    setError(null);
    try {
      const state = await fetchPortalState(jwt);
      const latestToken = localStorage.getItem("angryvpn_token");
      if (latestToken) setToken(latestToken);
      setPortal(state);
    } catch (err) {
      clearSessionTokens();
      setToken(null);
      setPortal(null);
      setError(err instanceof Error ? err.message : "Session expired");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem("angryvpn_token");
    if (saved) {
      setToken(saved);
      void loadPortal(saved);
    } else {
      setLoading(false);
    }
  }, [loadPortal]);

  const onLogin = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await loginPortal(handle.trim(), password);
      saveSessionTokens(res);
      setToken(res.access_token);
      await loadPortal(res.access_token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setSubmitting(false);
    }
  };

  const onLogout = async () => {
    await logoutPortal();
    setToken(null);
    setPortal(null);
    setResellerStats(null);
  };

  const onSendProof = async (orderCode: string) => {
    if (!token) return;
    const ref = (proofMap[orderCode] || "").trim();
    if (ref.length < 3) {
      setError("Enter at least 3 characters for your transfer reference.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await submitOrderProof(token, orderCode, ref);
      setNotice(`Payment reference submitted for ${orderCode}.`);
      await loadPortal(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save payment proof");
    } finally {
      setSubmitting(false);
    }
  };

  const onRequestAddon = async () => {
    if (!token) return;
    setSubmitting(true);
    setError(null);
    try {
      const ord = await createAddonOrder(token, "qris_umkm");
      setNotice(`Order add-on +50 GB (${ord.order_code}) senilai ${formatIdr(ord.amount_idr)} dibuat.`);
      await loadPortal(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to order quota add-on");
    } finally {
      setSubmitting(false);
    }
  };

  const onActivateReseller = async () => {
    if (!token) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await activateReseller(token);
      setResellerStats(res);
      await loadPortal(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to activate reseller code");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Navbar />
      <main id="main-content" className="flex-1 px-4 pb-16 pt-10 sm:px-6 sm:pt-12 lg:px-8">
        <div className="section-container">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="fluid-h2 font-semibold text-[#0f172a]">
                <WaveText text="Account Portal · Quota & Orders" accentColor="#0037f5" />
              </h1>
            </div>
            {portal && (
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => token && void loadPortal(token)}
                  className="btn-l2r btn-l2r-subtle inline-flex min-h-11 items-center gap-2 rounded-md px-3.5 text-xs font-semibold"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  className="btn-l2r btn-l2r-subtle inline-flex min-h-11 items-center gap-2 rounded-md px-3.5 text-xs font-semibold"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>

          {error && (
            <p role="alert" className="mt-5 rounded-md border border-[#0f172a] bg-[#f1f5f9] px-4 py-3 text-sm font-medium text-[#0f172a]">
              {error}
            </p>
          )}
          {notice && (
            <p className="mt-5 rounded-md border border-[#bfdbfe] bg-[#eef2ff] px-4 py-3 text-sm font-medium text-[#0037f5]">
              {notice}
            </p>
          )}

          {loading && <div className="cloud-panel mt-8 h-64 animate-pulse p-6" aria-busy="true" />}

          {!loading && !portal && (
            <div className="mt-8 grid gap-6 md:grid-cols-2">
              <form onSubmit={onLogin} className="cloud-panel space-y-4 p-6">
                <h2 className="text-xl font-bold text-[#0f172a]">Sign in to Account Portal</h2>
                <p className="text-sm text-[#475569]">
                  Use the WhatsApp number or email and password registered during your Free Trial or plan order.
                </p>

                <div>
                  <label htmlFor="login-handle" className="block text-xs font-bold text-[#0f172a]">
                    WhatsApp Number or Email
                  </label>
                  <input
                    id="login-handle"
                    type="text"
                    required
                    value={handle}
                    onChange={(e) => setHandle(e.target.value)}
                    placeholder="081234567890"
                    className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3.5 text-sm text-[#0f172a] placeholder:text-[#475569]"
                  />
                </div>

                <div>
                  <label htmlFor="login-password" className="block text-xs font-bold text-[#0f172a]">
                    Password
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3.5 text-sm text-[#0f172a]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-l2r btn-l2r-crimson inline-flex min-h-11 w-full items-center justify-center rounded-md px-5 text-sm font-semibold"
                >
                  {submitting ? "Checking..." : "Sign In"}
                </button>
              </form>

              <div className="cloud-panel flex flex-col justify-between p-6">
                <div>
                  <h2 className="text-xl font-bold text-[#0f172a]">New to AngryVPN?</h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                    Start with a free 7-day 1 GB trial or order a monthly plan from the home page.
                  </p>
                </div>
                <Link
                  href="/#paket"
                  className="btn-l2r btn-l2r-sky mt-6 inline-flex min-h-11 items-center justify-center rounded-md px-5 text-sm font-semibold"
                >
                  View Plans or Claim 1 GB Trial
                </Link>
              </div>
            </div>
          )}

          {!loading && portal && (
            <div className="mt-8 space-y-8">
              <div className="cloud-panel p-5 sm:p-6">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div>
                    <p className="text-base font-bold text-[#0f172a]">
                      {portal.display_name} · <span className="font-mono text-[#0037f5]">{portal.handle}</span>
                    </p>
                    <p className="mt-1 text-xs text-[#475569] sm:text-sm">
                      Referral Code:{" "}
                      <strong className="font-mono text-[#0f172a]">
                        {resellerStats?.reseller_code || portal.reseller_code || "Inactive"}
                      </strong>
                      {resellerStats && (
                        <span>
                          {" "}
                          · {resellerStats.paid_referral_count} paid orders · Commission {formatIdr(resellerStats.total_commission_idr)}
                        </span>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onActivateReseller}
                    disabled={submitting}
                    className="btn-l2r btn-l2r-sky inline-flex min-h-11 items-center rounded-md px-4 text-xs font-semibold sm:text-sm"
                  >
                    {portal.reseller_code ? "Check Reseller Earnings" : "Activate Reseller Program (15%)"}
                  </button>
                </div>
              </div>

              <section aria-labelledby="sub-heading" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 id="sub-heading" className="text-xl font-bold text-[#0f172a] sm:text-2xl">
                    Active VPN Subscriptions ({portal.subscriptions.length})
                  </h2>
                  {portal.subscriptions.some((s) => s.plan_code !== "trial") && (
                    <button
                      type="button"
                      onClick={onRequestAddon}
                      disabled={submitting}
                      className="btn-l2r btn-l2r-crimson inline-flex min-h-11 items-center gap-1.5 rounded-md px-4 text-xs font-semibold"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Add +50 GB Quota</span>
                    </button>
                  )}
                </div>

                {portal.subscriptions.length === 0 ? (
                  <div className="cloud-panel p-6 text-sm text-[#475569]">
                    No active VPN subscription yet. Submit payment proof in your order history below to activate your plan.
                  </div>
                ) : (
                  <div className="grid gap-6">
                    {portal.subscriptions.map((sub) => {
                      const pct = sub.total_quota_bytes
                        ? Math.min(100, Math.round((sub.used_bytes / sub.total_quota_bytes) * 100))
                        : 0;
                      return (
                        <div key={sub.id} className="cloud-panel grid gap-6 p-5 sm:p-6 lg:grid-cols-[1.2fr_0.8fr]">
                          <div className="space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="font-mono text-xs font-semibold uppercase text-[#0037f5]">
                                  {sub.plan_code} · Max {sub.max_devices} Devices
                                </p>
                                <h3 className="mt-1 font-mono text-lg font-bold text-[#0f172a]">
                                  {sub.marzban_username}
                                </h3>
                              </div>
                              <span className="rounded-[4px] border border-[#bfdbfe] bg-[#eef2ff] px-3 py-1 font-mono text-xs font-bold text-[#0037f5]">
                                {sub.status}
                              </span>
                            </div>

                            <div>
                              <div className="flex justify-between font-mono text-xs text-[#475569]">
                                <span>Used: {formatBytesToGb(sub.used_bytes)}</span>
                                <span>Limit: {formatBytesToGb(sub.total_quota_bytes)}</span>
                              </div>
                              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#e2e8f0]">
                                <div className="h-full bg-[#0037f5]" style={{ width: `${pct}%` }} />
                              </div>
                              <p className="mt-1.5 font-mono text-xs text-[#475569]">
                                Expires: {new Date(sub.expires_at).toLocaleString("en-US")}
                              </p>
                            </div>

                            <div className="space-y-2 text-xs">
                              {[
                                { k: `clash-${sub.id}`, l: "Primary Profile Clash / Hiddify", u: `${API_BASE_URL}${sub.clash_yaml_url}` },
                                { k: `v2-${sub.id}`, l: "v2rayNG Split Route Rules", u: `${API_BASE_URL}${sub.v2rayng_rules_url}` },
                                { k: `sr-${sub.id}`, l: "Shadowrocket Config (iPhone/iPad)", u: `${API_BASE_URL}${sub.shadowrocket_conf_url}` },
                                { k: `raw-${sub.id}`, l: "Universal Subscription Link", u: `${API_BASE_URL}${sub.angry_sub_url}` },
                              ].map((row) => (
                                <button
                                  key={row.k}
                                  type="button"
                                  onClick={() => void copy(row.k, row.u)}
                                  className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3.5 py-2 text-left text-[#0f172a] hover:border-[#0037f5]"
                                >
                                  <span className="truncate font-medium">{row.l}</span>
                                  {copiedKey === row.k ? (
                                    <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#0037f5]">
                                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                      Copied
                                    </span>
                                  ) : (
                                    <Copy className="h-3.5 w-3.5 shrink-0 text-[#0037f5]" aria-hidden="true" />
                                  )}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="flex flex-col items-center justify-center rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-4">
                            <div className="mb-3 flex flex-wrap justify-center gap-1.5">
                              {(
                                [
                                  ["clash", "Primary Profile"],
                                  ["v2rayng", "v2rayNG"],
                                  ["sub", "Universal"],
                                  ["first_link", "First Node"],
                                ] as const
                              ).map(([m, label]) => (
                                <button
                                  key={m}
                                  type="button"
                                  onClick={() => setQrMode(m)}
                                  aria-pressed={qrMode === m}
                                  className={`min-h-9 rounded px-2.5 py-1 text-[11px] font-semibold ${
                                    qrMode === m
                                      ? "bg-[#0037f5] text-white"
                                      : "border border-[#cbd5e1] bg-white text-[#475569]"
                                  }`}
                                >
                                  {label}
                                </button>
                              ))}
                            </div>
                            <div className="rounded-lg border border-[#cbd5e1] bg-white p-2.5">
                              <img
                                src={`${API_BASE_URL}/api/sub/${sub.sub_token}/qr.png?mode=${qrMode}`}
                                alt={`QR Code ${qrMode}`}
                                width={180}
                                height={180}
                                className="h-44 w-44"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section aria-labelledby="orders-heading" className="space-y-4">
                <h2 id="orders-heading" className="text-xl font-bold text-[#0f172a] sm:text-2xl">
                  Order History ({portal.orders.length})
                </h2>

                {portal.orders.length === 0 ? (
                  <div className="cloud-panel p-6 text-sm text-[#475569]">
                    No paid order history yet.
                  </div>
                ) : (
                  <div className="grid gap-4">
                    {portal.orders.map((ord) => (
                      <div key={ord.id} className="cloud-panel flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                        <div>
                          <p className="font-mono text-sm font-bold text-[#0f172a]">
                            {ord.order_code} · {ord.tier.toUpperCase()} ({formatIdr(ord.amount_idr)})
                          </p>
                          <p className="mt-1 text-xs text-[#475569]">
                            Duration: {ord.duration_months} mo · Devices: {ord.device_count} · Status:{" "}
                            <strong className="font-mono text-[#0037f5]">{ord.status}</strong>
                          </p>
                        </div>

                        {ord.status === "pending_payment" && (
                          <div className="flex flex-col gap-2 sm:flex-row">
                            <label htmlFor={`proof-${ord.order_code}`} className="sr-only">
                              Transfer reference {ord.order_code}
                            </label>
                            <input
                              id={`proof-${ord.order_code}`}
                              type="text"
                              value={proofMap[ord.order_code] || ""}
                              onChange={(e) =>
                                setProofMap((prev) => ({ ...prev, [ord.order_code]: e.target.value }))
                              }
                              placeholder="QRIS / transfer reference"
                              className="min-h-11 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 font-mono text-xs text-[#0f172a] placeholder:text-[#475569]"
                            />
                            <button
                              type="button"
                              onClick={() => void onSendProof(ord.order_code)}
                              disabled={submitting}
                              className="btn-l2r btn-l2r-sky inline-flex min-h-11 items-center justify-center rounded-md px-4 text-xs font-semibold"
                            >
                              Submit Proof
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
