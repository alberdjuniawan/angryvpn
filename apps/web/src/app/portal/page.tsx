"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { LogOut, Plus, RefreshCw } from "lucide-react";
import { useCopyFeedback } from "@/components/landing/TrialAndOrderModals";
import { PortalAuthCard } from "@/components/portal/PortalAuthCard";
import { PortalOrdersList } from "@/components/portal/PortalOrdersList";
import {
  PortalSubscriptionCard,
  type QrMode,
} from "@/components/portal/PortalSubscriptionCard";
import { Footer } from "@/components/shared/Footer";
import { WaveText } from "@/components/shared/MotionPrimitives";
import { Navbar } from "@/components/shared/Navbar";
import {
  activateReseller,
  clearSessionTokens,
  createAddonOrder,
  fetchPortalState,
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
  const [qrMode, setQrMode] = useState<QrMode>("clash");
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
            <h1 className="fluid-h2 font-semibold text-[#0f172a]">
              <WaveText text="Account Portal · Quota & Orders" accentColor="#0037f5" />
            </h1>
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
            <PortalAuthCard
              handle={handle}
              password={password}
              submitting={submitting}
              onHandleChange={setHandle}
              onPasswordChange={setPassword}
              onSubmit={onLogin}
            />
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
                          · {resellerStats.paid_referral_count} paid orders · Commission{" "}
                          {formatIdr(resellerStats.total_commission_idr)}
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
                    {portal.subscriptions.map((sub) => (
                      <PortalSubscriptionCard
                        key={sub.id}
                        sub={sub}
                        qrMode={qrMode}
                        copiedKey={copiedKey}
                        onQrModeChange={setQrMode}
                        onCopy={(k, v) => void copy(k, v)}
                      />
                    ))}
                  </div>
                )}
              </section>

              <PortalOrdersList
                orders={portal.orders}
                proofMap={proofMap}
                submitting={submitting}
                onProofChange={(code, val) => setProofMap((prev) => ({ ...prev, [code]: val }))}
                onSubmitProof={(code) => void onSendProof(code)}
              />
            </div>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
