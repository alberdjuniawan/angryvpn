"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { RefreshCw, Search, ShieldCheck } from "lucide-react";
import { WaveText } from "@/components/shared/MotionPrimitives";
import {
  fetchNodesStatus,
  inspectRouteTarget,
  type NodeStatusItem,
  type RouteCheckResponse,
} from "@/lib/api";

const DEMO_TARGETS = [
  { label: "Google", target: "www.google.com" },
  { label: "Netflix", target: "www.netflix.com" },
  { label: "Instagram", target: "instagram.com" },
  { label: "Zoom", target: "zoom.us" },
  { label: "WhatsApp", target: "web.whatsapp.com" },
  { label: "Spotify", target: "open.spotify.com" },
  { label: "Ad Tracker", target: "doubleclick.net" },
];

const SERVER_PURPOSE: Record<string, string> = {
  "lax-cmin2": "Trans-Pacific gateway for global websites and streaming.",
  "sg-entry-01": "Southeast Asia hub for calls and daily browsing.",
  "tyo-entry-01": "East Asia gateway for cross-region apps and media.",
  "jkt-exit-01": "Indonesian node for local banking and domestic web apps.",
};

const BASE_CLIENT_MOCK_MS: Record<string, number> = {
  "sg-entry-01": 18,
  "jkt-exit-01": 24,
  "tyo-entry-01": 62,
  "lax-cmin2": 138,
};

const FRIENDLY_DECISION: Record<
  RouteCheckResponse["decision"],
  { title: string; badge: string; detail: string }
> = {
  DIRECT: {
    title: "Direct Local",
    badge: "border-[#cbd5e1] bg-white text-[#0f172a]",
    detail: "Runs directly over your local ISP line without entering the VPN tunnel.",
  },
  TUNNEL: {
    title: "Encrypted Tunnel",
    badge: "border-[#bfdbfe] bg-[#eef2ff] text-[#0037f5]",
    detail: "Routed through your active gateway with end-to-end encryption.",
  },
  BLACKHOLE: {
    title: "Auto Blocked",
    badge: "border-[#0f172a] bg-[#0f172a] text-white",
    detail: "Blocked at DNS before ad trackers or telemetry scripts load.",
  },
};

const HEALTH_BADGE: Record<NodeStatusItem["health"], { cls: string; dotCls: string; label: string }> = {
  healthy: {
    cls: "border-[#bfdbfe] bg-[#eef2ff] text-[#0037f5]",
    dotCls: "bg-[#0037f5]",
    label: "Online",
  },
  degraded: {
    cls: "border-[#cbd5e1] bg-[#f1f5f9] text-[#334155]",
    dotCls: "bg-[#64748b]",
    label: "Busy",
  },
  maintenance: {
    cls: "border-[#0f172a] bg-[#0f172a] text-white",
    dotCls: "bg-white",
    label: "Maintenance",
  },
};

export function RutePintarLab() {
  const [nodes, setNodes] = useState<NodeStatusItem[]>([]);
  const [nodesLoading, setNodesLoading] = useState(true);
  const [nodesError, setNodesError] = useState<string | null>(null);
  const [selectedCode, setSelectedCode] = useState<string>("sg-entry-01");
  const [pingRound, setPingRound] = useState(0);

  const [target, setTarget] = useState("www.google.com");
  const [decision, setDecision] = useState<RouteCheckResponse["decision"]>("TUNNEL");
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  const loadNodes = useCallback(async () => {
    setNodesLoading(true);
    setNodesError(null);
    try {
      const data = await fetchNodesStatus();
      const commercial = data.nodes.filter((n) => n.is_commercial_allowed);
      setNodes(commercial);
      if (commercial.length > 0) {
        setSelectedCode((prev) =>
          commercial.some((n) => n.code === prev) ? prev : commercial[0].code,
        );
      }
      setPingRound((r) => r + 1);
    } catch (err) {
      setNodesError(err instanceof Error ? err.message : "Failed to load gateway list");
    } finally {
      setNodesLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNodes();
  }, [loadNodes]);

  const runCheck = async (value: string) => {
    const cleaned = value.trim();
    if (!cleaned) {
      setRouteError("Enter an app name or domain to test routing.");
      return;
    }
    setTarget(cleaned);
    setRouteLoading(true);
    setRouteError(null);
    try {
      const res = await inspectRouteTarget(cleaned);
      setDecision(res.decision);
    } catch (err) {
      setRouteError(err instanceof Error ? err.message : "Route check failed");
    } finally {
      setRouteLoading(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runCheck(target);
  };

  const activeNode = nodes.find((n) => n.code === selectedCode) ?? nodes[0] ?? null;

  const getMockPingMs = (node: NodeStatusItem, idx: number): number => {
    const base = BASE_CLIENT_MOCK_MS[node.code] ?? node.probe_latency_ms ?? node.baseline_rtt_ms ?? 45;
    const wave = ((pingRound * 3 + idx * 5) % 7) - 3;
    return Math.max(11, base + wave);
  };

  const activeIndex = Math.max(0, nodes.findIndex((n) => n.code === activeNode?.code));
  const activeMs = activeNode ? getMockPingMs(activeNode, activeIndex) : 18;
  const visual = FRIENDLY_DECISION[decision];

  return (
    <section
      id="koneksi"
      className="desktop-page-section relative border-t border-[#e2e8f0] bg-[#f8fafc]/82 px-4 py-12 sm:px-6 lg:px-8"
    >
      <div className="section-container">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-3xl">
            <h2 className="fluid-h2 font-bold text-[#0f172a]">
              <WaveText text="Server locations and route check." accentColor="#0037f5" />
            </h2>
            <p className="mt-2.5 text-base leading-relaxed text-[#475569] sm:text-lg">
              Inspect regional gateway availability alongside live per-domain split routing.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadNodes()}
            disabled={nodesLoading}
            className="btn-l2r btn-l2r-subtle inline-flex min-h-11 shrink-0 items-center gap-2 self-start rounded-md px-5 text-sm font-semibold sm:self-auto"
          >
            <RefreshCw className={`h-4 w-4 ${nodesLoading ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>Refresh Latency</span>
          </button>
        </div>

        <div className="mt-8 grid items-stretch gap-6 lg:grid-cols-[1.12fr_0.88fr]">
          {/* Left Panel: Architectural Gateway Ledger */}
          <div className="cloud-panel flex flex-col justify-between overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] bg-[#f8fafc] px-6 py-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="h-2.5 w-2.5 rounded-[2px] bg-[#0037f5]" aria-hidden="true" />
                <span className="text-base font-bold text-[#0f172a]">
                  {activeNode ? `${activeNode.city}, ${activeNode.country}` : "Regional Gateways"}
                </span>
                <span className="rounded-[4px] border border-[#cbd5e1] bg-white px-2.5 py-0.5 font-mono text-xs font-semibold text-[#334155]">
                  VLESS + XTLS
                </span>
              </div>
              <span className="tabular-mono text-sm font-semibold text-[#475569]">
                ~{activeMs} ms (preview)
              </span>
            </div>

            <div className="flex-1 p-5 sm:p-6">
              {nodesLoading && nodes.length === 0 ? (
                <div className="h-64 animate-pulse rounded-lg bg-[#f1f5f9]" aria-busy="true" />
              ) : nodesError ? (
                <p className="rounded-md border border-[#0f172a] bg-[#f1f5f9] px-4 py-3 text-sm font-medium text-[#0f172a]">
                  {nodesError}
                </p>
              ) : nodes.length === 0 ? (
                <p className="text-sm text-[#475569]">Gateway locations are refreshing.</p>
              ) : (
                <div className="divide-y divide-[#e2e8f0] rounded-lg border border-[#e2e8f0]">
                  {nodes.map((node, idx) => {
                    const selected = activeNode?.code === node.code;
                    const badge = HEALTH_BADGE[node.health];
                    const ms = getMockPingMs(node, idx);
                    return (
                      <button
                        key={node.code}
                        type="button"
                        onClick={() => {
                          setSelectedCode(node.code);
                          setPingRound((r) => r + 1);
                        }}
                        aria-pressed={selected}
                        className={`flex w-full items-center justify-between gap-4 border-l-4 px-5 py-4 text-left transition-colors ${
                          selected
                            ? "border-l-[#0037f5] bg-[#eef2ff]/60"
                            : "border-l-transparent bg-white hover:bg-[#f8fafc]"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="text-base font-bold text-[#0f172a]">
                              {node.city}, {node.country}
                            </span>
                            <span className="font-mono text-xs text-[#64748b]">{node.code}</span>
                          </div>
                          <p className="mt-1 line-clamp-1 text-sm text-[#475569]">
                            {SERVER_PURPOSE[node.code] ?? node.route_note}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-4">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-[4px] border px-2.5 py-1 text-xs font-semibold ${badge.cls}`}
                          >
                            <span className={`h-2 w-2 rounded-[1px] ${badge.dotCls}`} aria-hidden="true" />
                            {badge.label}
                          </span>

                          <div className="w-16 text-right">
                            <span className="tabular-mono block text-base font-bold text-[#0f172a]">
                              {ms} ms
                            </span>
                            <span
                              className={`text-xs font-semibold ${
                                selected ? "text-[#0037f5]" : "text-[#64748b]"
                              }`}
                            >
                              {selected ? "Selected" : "Select"}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="border-t border-[#e2e8f0] bg-[#f8fafc] px-6 py-3 text-xs text-[#475569]">
              Node online availability syncs from the backend; ms latency values are client previews.
            </div>
          </div>

          {/* Right Panel: Live Split-Route Domain Verifier */}
          <div className="cloud-panel flex flex-col justify-between p-6 sm:p-8">
            <div>
              <h3 className="text-xl font-bold text-[#0f172a]">
                <WaveText text="Domain route check" lift="sm" />
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#475569]">
                Test how AngryVPN classifies any app domain against live split-routing and DNS filter rules.
              </p>

              <form onSubmit={onSubmit} className="mt-5 flex flex-col gap-3 sm:flex-row">
                <label htmlFor="route-check-input" className="sr-only">
                  Check app or domain route
                </label>
                <input
                  id="route-check-input"
                  type="text"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  placeholder="Enter domain (e.g. zoom.us)"
                  className="min-h-12 flex-1 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-4 text-base text-[#0f172a] placeholder:text-[#64748b] focus:border-[#0037f5] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={routeLoading}
                  className="btn-l2r btn-l2r-sky inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-md px-5 text-sm font-semibold sm:text-base"
                >
                  <Search className="h-4 w-4" aria-hidden="true" />
                  <span>{routeLoading ? "Checking..." : "Check Route"}</span>
                </button>
              </form>

              <div className="mt-4 flex flex-wrap gap-2">
                {DEMO_TARGETS.map((item) => {
                  const active = target === item.target;
                  return (
                    <button
                      key={item.target}
                      type="button"
                      onClick={() => void runCheck(item.target)}
                      className={`min-h-9 rounded-md border px-3.5 py-1.5 text-xs font-medium sm:text-sm ${
                        active
                          ? "border-[#0f172a] bg-[#0f172a] font-semibold text-white"
                          : "border-[#cbd5e1] bg-white text-[#334155] hover:border-[#0f172a]"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {routeError && (
                <p role="alert" className="mt-3 text-sm font-semibold text-[#0f172a]">
                  {routeError}
                </p>
              )}
            </div>

            <div className="mt-6 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-sm font-semibold text-[#0f172a]">{target}</span>
                <span
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-[4px] border px-3 py-1 text-xs font-bold sm:text-sm ${visual.badge}`}
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  {visual.title}
                </span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[#334155] sm:text-base">
                {visual.detail}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
