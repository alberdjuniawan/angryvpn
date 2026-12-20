"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Check, Copy, X } from "lucide-react";
import {
  API_BASE_URL,
  claimFreeTrial,
  createOrder,
  formatIdr,
  saveSessionTokens,
  submitOrderProof,
  type OrderSummary,
  type PlanOption,
  type SubscriptionSummary,
} from "@/lib/api";

export function useCopyFeedback() {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setCopiedKey(null);
    }
  };

  return { copiedKey, copy };
}

function ModalShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#cbd5e1] bg-white p-5 text-[#0f172a] shadow-2xl sm:p-7"
      >
        <div className="flex items-center justify-between gap-3 border-b border-[#e2e8f0] pb-4">
          <h2 className="text-lg font-bold text-[#0f172a] sm:text-xl">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-[#cbd5e1] text-[#475569] hover:bg-[#f1f5f9] hover:text-[#0f172a]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}

export function TrialModal({ onClose }: { onClose: () => void }) {
  const [displayName, setDisplayName] = useState("");
  const [handle, setHandle] = useState("");
  const [password, setPassword] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sub, setSub] = useState<SubscriptionSummary | null>(null);
  const { copiedKey, copy } = useCopyFeedback();

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await claimFreeTrial({
        display_name: displayName.trim(),
        handle: handle.trim(),
        password,
        referral_code: referralCode.trim() || undefined,
      });
      saveSessionTokens(res);
      setSub(res.subscription);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create trial account");
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalShell title="Activate 1 GB Free Trial (7 Days)" onClose={onClose}>
      {!sub ? (
        <form onSubmit={onSubmit} className="space-y-4">
          <p className="text-sm text-[#475569]">
            One trial per account. Your 1 GB quota activates immediately with automatic split routing.
          </p>

          <div>
            <label htmlFor="trial-name" className="block text-xs font-bold text-[#0f172a]">
              Display Name
            </label>
            <input
              id="trial-name"
              type="text"
              required
              minLength={2}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Alex Putra"
              className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3.5 text-sm text-[#0f172a] placeholder:text-[#475569]"
            />
          </div>

          <div>
            <label htmlFor="trial-handle" className="block text-xs font-bold text-[#0f172a]">
              WhatsApp Number or Email
            </label>
            <input
              id="trial-handle"
              type="text"
              required
              minLength={5}
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="081234567890 or name@email.com"
              className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3.5 text-sm text-[#0f172a] placeholder:text-[#475569]"
            />
          </div>

          <div>
            <label htmlFor="trial-password" className="block text-xs font-bold text-[#0f172a]">
              Portal Password (min. 8 characters)
            </label>
            <input
              id="trial-password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3.5 text-sm text-[#0f172a]"
            />
          </div>

          <div>
            <label htmlFor="trial-ref" className="block text-xs font-semibold text-[#475569]">
              Referral Code (optional)
            </label>
            <input
              id="trial-ref"
              type="text"
              value={referralCode}
              onChange={(e) => setReferralCode(e.target.value)}
              placeholder="Leave blank if none"
              className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3.5 font-mono text-sm text-[#0f172a] placeholder:text-[#475569]"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm font-semibold text-[#0f172a]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-l2r btn-l2r-crimson inline-flex min-h-11 w-full items-center justify-center rounded-md px-5 text-sm font-semibold"
          >
            {loading ? "Preparing trial account..." : "Activate 1 GB Trial"}
          </button>
        </form>
      ) : (
        <div className="space-y-4">
          <p className="rounded-md border border-[#bfdbfe] bg-[#eef2ff] px-3.5 py-2.5 text-sm font-medium text-[#0037f5]">
            Trial account ready ({sub.marzban_username}). Scan the QR code in your VPN app or copy a profile link below.
          </p>

          <div className="flex justify-center rounded-lg border border-[#cbd5e1] bg-white p-3">
            <img
              src={`${API_BASE_URL}/api/sub/${sub.sub_token}/qr.png?mode=clash`}
              alt="Smart Route profile QR code"
              width={190}
              height={190}
              className="h-44 w-44"
            />
          </div>

          <div className="space-y-2 text-xs">
            {[
              { key: "clash", label: "Copy Primary Profile Link (Android / Desktop)", url: `${API_BASE_URL}${sub.clash_yaml_url}` },
              { key: "v2ng", label: "Copy v2rayNG Split Route Rules", url: `${API_BASE_URL}${sub.v2rayng_rules_url}` },
              { key: "sub", label: "Copy Universal Subscription Link", url: `${API_BASE_URL}${sub.angry_sub_url}` },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => void copy(item.key, item.url)}
                className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md border border-[#cbd5e1] bg-[#eff6ff] px-3.5 py-2 text-left text-[#0f172a] hover:border-[#38bdf8]"
              >
                <span className="truncate font-medium">{item.label}</span>
                {copiedKey === item.key ? (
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

          <Link
            href="/portal"
            onClick={onClose}
            className="btn-l2r btn-l2r-sky inline-flex min-h-11 w-full items-center justify-center rounded-md px-5 text-sm font-semibold"
          >
            Manage Account in Customer Portal
          </Link>
        </div>
      )}
    </ModalShell>
  );
}

export function OrderModal({
  plan,
  onClose,
}: {
  plan: PlanOption;
  onClose: () => void;
}) {
  const [displayName, setDisplayName] = useState("");
  const [handle, setHandle] = useState("");
  const [password, setPassword] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"qris_umkm" | "bank_transfer">("qris_umkm");
  const [referralCode, setReferralCode] = useState("");
  const [proofRef, setProofRef] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [order, setOrder] = useState<OrderSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmitOrder = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await createOrder({
        display_name: displayName.trim(),
        handle: handle.trim(),
        password,
        tier: plan.tier,
        duration_months: plan.duration_months,
        device_count: plan.device_count,
        payment_method: paymentMethod,
        referral_code: referralCode.trim() || undefined,
      });
      saveSessionTokens(res);
      setToken(res.access_token);
      setOrder(res.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create order");
    } finally {
      setLoading(false);
    }
  };

  const onSubmitProof = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !order) return;
    setLoading(true);
    setError(null);
    try {
      const updated = await submitOrderProof(token, order.order_code, proofRef.trim());
      setOrder(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit transfer proof");
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalShell
      title={`Order ${plan.tier_label} · ${plan.duration_months} ${plan.duration_months === 1 ? "Month" : "Months"} (${plan.device_count} ${plan.device_count === 1 ? "Dev" : "Devs"})`}
      onClose={onClose}
    >
      {!order ? (
        <form onSubmit={onSubmitOrder} className="space-y-4">
          <div className="rounded-lg border border-[#bfdbfe] bg-[#eff6ff] p-3.5">
            <p className="font-mono text-lg font-bold text-[#0f172a]">
              Total: {formatIdr(plan.price_idr)}
            </p>
            <p className="text-xs text-[#475569]">
              Quota {plan.total_quota_gb} GB / mo · auto-resets every 30 days
            </p>
          </div>

          <div>
            <label htmlFor="order-name" className="block text-xs font-bold text-[#0f172a]">
              Display Name
            </label>
            <input
              id="order-name"
              type="text"
              required
              minLength={2}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3.5 text-sm text-[#0f172a]"
            />
          </div>

          <div>
            <label htmlFor="order-handle" className="block text-xs font-bold text-[#0f172a]">
              WhatsApp or Email (use same contact when renewing)
            </label>
            <input
              id="order-handle"
              type="text"
              required
              minLength={5}
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3.5 text-sm text-[#0f172a]"
            />
          </div>

          <div>
            <label htmlFor="order-password" className="block text-xs font-bold text-[#0f172a]">
              Portal Password (min. 8 characters)
            </label>
            <input
              id="order-password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3.5 text-sm text-[#0f172a]"
            />
          </div>

          <div>
            <span className="block text-xs font-bold text-[#0f172a]">Payment Method (IDR)</span>
            <div className="mt-1.5 grid grid-cols-2 gap-2.5">
              {[
                { id: "qris_umkm" as const, label: "QRIS Indonesia" },
                { id: "bank_transfer" as const, label: "Bank Transfer BCA / Mandiri" },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPaymentMethod(m.id)}
                  aria-pressed={paymentMethod === m.id}
                  className={`min-h-11 rounded-md border px-3 text-xs font-semibold ${
                    paymentMethod === m.id
                      ? "border-[#38bdf8] bg-[#0037f5] text-white"
                      : "border-[#cbd5e1] bg-[#eff6ff] text-[#475569]"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="order-ref" className="block text-xs font-semibold text-[#475569]">
              Referral Code (optional)
            </label>
            <input
              id="order-ref"
              type="text"
              value={referralCode}
              onChange={(e) => setReferralCode(e.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3.5 font-mono text-sm text-[#0f172a]"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm font-semibold text-[#0f172a]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-l2r btn-l2r-crimson inline-flex min-h-11 w-full items-center justify-center rounded-md px-5 text-sm font-semibold"
          >
            {loading ? "Saving order..." : "Create Order Code"}
          </button>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="rounded-lg border border-[#bfdbfe] bg-[#eff6ff] p-4">
            <p className="font-mono text-xs uppercase text-[#475569]">Order Code</p>
            <p className="mt-1 font-mono text-xl font-bold text-[#0f172a]">{order.order_code}</p>
            <p className="mt-1 text-sm text-[#475569]">
              Amount: <strong className="font-mono text-[#0f172a]">{formatIdr(order.amount_idr)}</strong> · Status:{" "}
              <strong className="font-mono text-[#0037f5]">{order.status}</strong>
            </p>
          </div>

          {order.status === "pending_payment" ? (
            <form onSubmit={onSubmitProof} className="space-y-3">
              <p className="text-xs leading-relaxed text-[#475569]">
                Transfer the exact amount above with note{" "}
                <strong className="font-mono text-[#0f172a]">{order.order_code}</strong>, then submit your transfer receipt reference for activation.
              </p>
              <div>
                <label htmlFor="proof-ref" className="block text-xs font-bold text-[#0f172a]">
                  Payment Reference / Transfer Note
                </label>
                <input
                  id="proof-ref"
                  type="text"
                  required
                  minLength={3}
                  value={proofRef}
                  onChange={(e) => setProofRef(e.target.value)}
                  placeholder="e.g. QRIS-BCA-082910"
                  className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3.5 font-mono text-sm text-[#0f172a] placeholder:text-[#475569]"
                />
              </div>
              {error && (
                <p role="alert" className="text-sm font-semibold text-[#0f172a]">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={loading}
                className="btn-l2r btn-l2r-sky inline-flex min-h-11 w-full items-center justify-center rounded-md px-5 text-sm font-semibold"
              >
                {loading ? "Submitting..." : "Submit Payment Reference"}
              </button>
            </form>
          ) : (
            <p className="rounded-md border border-[#bfdbfe] bg-[#eef2ff] p-3.5 text-sm font-medium text-[#0037f5]">
              Payment proof recorded ({order.payment_reference}). Once verified, your plan activates automatically in the Account Portal.
            </p>
          )}

          <Link
            href="/portal"
            onClick={onClose}
            className="btn-l2r btn-l2r-subtle inline-flex min-h-11 w-full items-center justify-center rounded-md px-4 text-sm font-semibold"
          >
            Track Status in Account Portal
          </Link>
        </div>
      )}
    </ModalShell>
  );
}
