"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, RefreshCw } from "lucide-react";
import { WaveText } from "@/components/shared/MotionPrimitives";
import {
  fetchPlans,
  formatIdr,
  type CatalogResponse,
  type PlanOption,
} from "@/lib/api";

const DURATIONS: { value: 1 | 3 | 6 | 12; label: string; note?: string }[] = [
  { value: 1, label: "1 Month" },
  { value: 3, label: "3 Months" },
  { value: 6, label: "6 Months", note: "1 Semester" },
  { value: 12, label: "12 Months", note: "1 Year" },
];

export function PricingConfigurator({
  onSelectOrder,
  onOpenTrial,
}: {
  onSelectOrder: (plan: PlanOption) => void;
  onOpenTrial: () => void;
}) {
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [tier, setTier] = useState<"basic" | "reguler">("basic");
  const [duration, setDuration] = useState<1 | 3 | 6 | 12>(6);
  const [devices, setDevices] = useState<1 | 2 | 3>(1);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchPlans();
      setCatalog(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load pricing catalog");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const allowedDevices = useMemo((): number[] => {
    if (!catalog) return tier === "basic" ? [1, 2] : [2, 3];
    return catalog.tiers[tier].allowed_devices;
  }, [catalog, tier]);

  useEffect(() => {
    if (!allowedDevices.includes(devices)) {
      setDevices(allowedDevices[0] as 1 | 2 | 3);
    }
  }, [allowedDevices, devices]);

  const activePlan = useMemo(() => {
    if (!catalog) return null;
    return (
      catalog.options.find(
        (opt) =>
          opt.tier === tier &&
          opt.duration_months === duration &&
          opt.device_count === devices,
      ) ?? null
    );
  }, [catalog, tier, duration, devices]);

  return (
    <section
      id="paket"
      className="desktop-page-section relative border-t border-[#e2e8f0] bg-white/78 px-4 py-12 sm:px-6 lg:px-8"
    >
      <div className="section-container">
        <div className="max-w-3xl">
          <h2 className="fluid-h2 font-bold text-[#0f172a]">
            <WaveText text="Simple monthly plans." accentColor="#0037f5" />
          </h2>
          <p className="mt-2.5 text-base leading-relaxed text-[#475569] sm:text-lg">
            Begin with a free 1 GB trial, or pick a Rupiah tier with automatic 30-day quota resets.
          </p>
        </div>

        {loading && (
          <div className="mt-8 space-y-4" aria-busy="true">
            <div className="h-20 animate-pulse rounded-xl bg-[#e2e8f0]/75" />
            <div className="h-80 animate-pulse rounded-xl bg-[#e2e8f0]/75" />
          </div>
        )}

        {!loading && error && (
          <div className="cloud-panel mt-8 flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
            <div>
              <p className="text-base font-bold text-[#0f172a]">Unable to load plan catalog</p>
              <p className="mt-0.5 text-sm text-[#475569]">{error}</p>
            </div>
            <button
              type="button"
              onClick={() => void loadCatalog()}
              className="btn-l2r btn-l2r-sky inline-flex min-h-11 items-center gap-2 rounded-md px-5 text-sm font-semibold"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {!loading && !error && catalog && activePlan && (
          <div className="mt-8 space-y-6">
            {/* Compact Free Trial Banner */}
            <div className="cloud-panel flex flex-col justify-between gap-4 bg-[#eef2ff] px-6 py-5 sm:flex-row sm:items-center sm:px-8">
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <h3 className="text-lg font-bold text-[#0f172a] sm:text-xl">
                    <WaveText text="Free 7-Day Trial" lift="sm" />
                  </h3>
                  <span className="tabular-mono rounded-[4px] border border-[#bfdbfe] bg-white px-2.5 py-0.5 text-xs font-bold text-[#0037f5] sm:text-sm">
                    Rp0 · {catalog.trial.quota_gb} GB · {catalog.trial.device_count} Device
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-[#334155]">
                  Access all 4 gateways with automatic split routing and DNS filtering before paying anything.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenTrial}
                className="btn-l2r btn-l2r-sky inline-flex min-h-12 shrink-0 items-center justify-center rounded-md px-6 text-sm font-bold sm:text-base"
              >
                Claim 1 GB Free Trial
              </button>
            </div>

            {/* Unified Horizontal Split Plan Builder */}
            <div className="cloud-panel grid overflow-hidden lg:grid-cols-[1.18fr_0.82fr]">
              <div className="space-y-7 p-7 sm:p-8">
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wide text-[#475569]">Tier</h3>
                  <div className="mt-3 grid gap-3.5 sm:grid-cols-2">
                    {(["basic", "reguler"] as const).map((key) => {
                      const info = catalog.tiers[key];
                      const selected = tier === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setTier(key)}
                          aria-pressed={selected}
                          className={`flex min-h-14 flex-col items-start rounded-lg border px-5 py-4 text-left transition-colors ${
                            selected
                              ? "border-[#0037f5] bg-[#eef2ff]/75 text-[#0f172a]"
                              : "border-[#cbd5e1] bg-white text-[#334155] hover:border-[#94a3b8]"
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-2">
                            <span className="text-base font-bold text-[#0f172a]">
                              {info.label} · {info.quota_per_device_gb} GB
                            </span>
                            {selected && (
                              <span className="text-xs font-bold text-[#0037f5]">Selected</span>
                            )}
                          </div>
                          <span className="mt-1 text-sm text-[#475569]">
                            {key === "basic" ? "Daily browsing & banking (1-2 dev)" : "HD streaming & work (2-3 dev)"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wide text-[#475569]">Devices</h3>
                  <div className="mt-3 flex flex-wrap gap-3">
                    {allowedDevices.map((devCount) => {
                      const selected = devices === devCount;
                      return (
                        <button
                          key={devCount}
                          type="button"
                          onClick={() => setDevices(devCount as 1 | 2 | 3)}
                          aria-pressed={selected}
                          className={`min-h-12 rounded-lg border px-5 py-2.5 text-sm font-semibold sm:text-base ${
                            selected
                              ? "border-[#0f172a] bg-[#0f172a] text-white"
                              : "border-[#cbd5e1] bg-white text-[#334155] hover:border-[#0f172a]"
                          }`}
                        >
                          {devCount} {devCount === 1 ? "Device" : "Devices"} ({devCount * activePlan.quota_per_device_gb} GB/mo)
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wide text-[#475569]">Billing cycle</h3>
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {DURATIONS.map((d) => {
                      const selected = duration === d.value;
                      return (
                        <button
                          key={d.value}
                          type="button"
                          onClick={() => setDuration(d.value)}
                          aria-pressed={selected}
                          className={`flex min-h-16 flex-col items-start justify-center rounded-lg border px-4 py-3 text-left ${
                            selected
                              ? "border-[#0f172a] bg-[#0f172a] text-white"
                              : "border-[#cbd5e1] bg-white text-[#334155] hover:border-[#0f172a]"
                          }`}
                        >
                          <span className="text-sm font-bold sm:text-base">{d.label}</span>
                          {d.note && (
                            <span className={`text-xs ${selected ? "text-[#cbd5e1]" : "text-[#475569]"}`}>
                              {d.note}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-between border-t border-[#e2e8f0] bg-[#f8fafc] p-7 sm:p-8 lg:border-l lg:border-t-0">
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-xl font-bold text-[#0f172a]">
                      <WaveText text={`AngryVPN ${activePlan.tier_label}`} lift="sm" />
                    </h3>
                    <span className="tabular-mono text-sm font-semibold text-[#475569]">
                      {activePlan.duration_months}{" "}
                      {activePlan.duration_months === 1 ? "Month" : "Months"} ·{" "}
                      {activePlan.device_count}{" "}
                      {activePlan.device_count === 1 ? "Device" : "Devices"}
                    </span>
                  </div>

                  <p className="tabular-mono mt-4 text-4xl font-extrabold tracking-tight text-[#0f172a] sm:text-5xl">
                    {formatIdr(activePlan.price_idr)}
                  </p>
                  <p className="tabular-mono mt-1.5 text-sm text-[#475569]">
                    {formatIdr(activePlan.monthly_effective_idr)} / mo ·{" "}
                    {formatIdr(Math.round(activePlan.monthly_effective_idr / activePlan.device_count))} / device
                  </p>

                  <ul className="mt-6 space-y-3 border-t border-[#e2e8f0] pt-6 text-sm text-[#334155] sm:text-base">
                    <li className="flex items-center gap-2.5">
                      <Check className="h-5 w-5 shrink-0 text-[#0037f5]" aria-hidden="true" />
                      <span>
                        <strong>{activePlan.total_quota_gb} GB / mo</strong> bandwidth (resets every 30 days)
                      </span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="h-5 w-5 shrink-0 text-[#0037f5]" aria-hidden="true" />
                      <span>All 4 gateways &amp; DNS tracker filter</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="h-5 w-5 shrink-0 text-[#0037f5]" aria-hidden="true" />
                      <span>+50 GB Add-On available ({formatIdr(catalog.tiers[tier].addon_50gb_idr)})</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectOrder(activePlan)}
                  className="btn-l2r btn-l2r-crimson mt-7 inline-flex min-h-14 w-full items-center justify-center rounded-lg px-6 text-base font-bold"
                >
                  Create Order &amp; Pay QRIS / Bank
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
