"use client";

import { useMemo, useState } from "react";
import { formatBytesToGb, formatIdr, type AdminOverviewResponse, type NodeStatusItem } from "@/lib/api";

export function RevenueBarChart({
  data,
  statusBreakdown,
}: {
  data: AdminOverviewResponse["charts"]["revenue_by_day"];
  statusBreakdown: AdminOverviewResponse["charts"]["orders_by_status"];
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxRev = Math.max(100_000, ...data.map((d) => d.revenue_idr));
  const chartW = 540;
  const chartH = 190;
  const padL = 56;
  const padB = 28;
  const plotW = chartW - padL - 12;
  const plotH = chartH - padB - 14;
  const stepX = plotW / Math.max(1, data.length);
  const barW = Math.min(34, stepX * 0.56);

  const activePoint = hoveredIdx !== null ? data[hoveredIdx] : data[data.length - 1];

  return (
    <div className="cloud-panel flex flex-col justify-between p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-[#0f172a] sm:text-lg">
            Daily Paid Revenue &amp; Order Flow (7d)
          </h3>
          <p className="mt-0.5 text-xs text-[#475569]">
            Live aggregation from PostgreSQL verified IDR orders
          </p>
        </div>
        {activePoint && (
          <div className="rounded-md border border-[#bfdbfe] bg-[#eef2ff] px-3 py-1.5 text-right">
            <span className="block font-mono text-[11px] font-semibold text-[#0037f5]">
              {activePoint.label} · {activePoint.order_count} orders
            </span>
            <span className="font-mono text-xs font-bold text-[#0f172a]">
              {formatIdr(activePoint.revenue_idr)}
            </span>
          </div>
        )}
      </div>

      <div className="mt-4 overflow-x-auto">
        <svg viewBox={`0 0 ${chartW} ${chartH}`} className="h-48 w-full min-w-[380px]">
          {[0, 0.5, 1].map((pct) => {
            const y = 14 + plotH * (1 - pct);
            const labelVal = Math.round(maxRev * pct);
            return (
              <g key={pct}>
                <line
                  x1={padL}
                  y1={y}
                  x2={chartW - 8}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray="3 3"
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-[#64748b] font-mono text-[10px]"
                >
                  {labelVal === 0 ? "0" : `${Math.round(labelVal / 1000)}k`}
                </text>
              </g>
            );
          })}

          {data.map((d, idx) => {
            const h = Math.max(4, (d.revenue_idr / maxRev) * plotH);
            const x = padL + idx * stepX + (stepX - barW) / 2;
            const y = 14 + plotH - h;
            const isActive = hoveredIdx === idx;
            return (
              <g
                key={d.label}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <rect
                  x={x}
                  y={d.revenue_idr === 0 ? 14 + plotH - 4 : y}
                  width={barW}
                  height={d.revenue_idr === 0 ? 4 : h}
                  rx={4}
                  fill={isActive ? "#0f172a" : d.revenue_idr > 0 ? "#0037f5" : "#cbd5e1"}
                />
                <text
                  x={x + barW / 2}
                  y={chartH - 8}
                  textAnchor="middle"
                  className="fill-[#475569] font-mono text-[10px]"
                >
                  {d.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[#e2e8f0] pt-4 sm:grid-cols-4">
        {statusBreakdown.map((item) => (
          <div key={item.status} className="rounded-md bg-[#f8fafc] px-3 py-2">
            <span className="block text-[11px] font-medium text-[#475569]">{item.label}</span>
            <span className="tabular-mono text-sm font-bold text-[#0f172a]">{item.count}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function QuotaAndLatencyCharts({
  quotaByPlan,
  snapshots,
}: {
  quotaByPlan: AdminOverviewResponse["charts"]["quota_by_plan"];
  snapshots: AdminOverviewResponse["charts"]["node_snapshots"];
}) {
  const [selectedCode, setSelectedCode] = useState<string>("ALL");
  const nodeCodes = useMemo(
    () => Array.from(new Set(snapshots.map((s) => s.node_code))),
    [snapshots],
  );
  const filtered = useMemo(() => {
    const list =
      selectedCode === "ALL" ? snapshots : snapshots.filter((s) => s.node_code === selectedCode);
    return list.slice(-18);
  }, [snapshots, selectedCode]);

  const maxRtt = Math.max(80, ...filtered.map((s) => s.latency_ms));
  const w = 540;
  const h = 165;
  const padL = 42;
  const padB = 24;
  const plotW = w - padL - 12;
  const plotH = h - padB - 14;

  const polylinePoints = filtered
    .map((pt, i) => {
      const x = padL + (filtered.length <= 1 ? plotW / 2 : (i / (filtered.length - 1)) * plotW);
      const y = 14 + plotH - (pt.latency_ms / maxRtt) * plotH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <div className="cloud-panel flex flex-col justify-between p-5 sm:p-6">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[#0f172a] sm:text-lg">
              Probe Latency History &amp; Quota Utilization
            </h3>
            <p className="mt-0.5 text-xs text-[#475569]">
              Recorded TCP round-trip samples and allocated vs used bandwidth per plan
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCode("ALL")}
              className={`min-h-8 rounded border px-2.5 text-xs font-semibold ${
                selectedCode === "ALL"
                  ? "border-[#0037f5] bg-[#0037f5] text-white"
                  : "border-[#cbd5e1] bg-white text-[#334155]"
              }`}
            >
              All
            </button>
            {nodeCodes.map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setSelectedCode(code)}
                className={`min-h-8 rounded border px-2.5 font-mono text-xs ${
                  selectedCode === code
                    ? "border-[#0037f5] bg-[#0037f5] font-semibold text-white"
                    : "border-[#cbd5e1] bg-white text-[#334155]"
                }`}
              >
                {code}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 overflow-x-auto">
          {filtered.length === 0 ? (
            <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-[#cbd5e1] text-xs text-[#64748b]">
              Run Sync &amp; Probe to record node latency points
            </div>
          ) : (
            <svg viewBox={`0 0 ${w} ${h}`} className="h-40 w-full min-w-[360px]">
              {[0, 0.5, 1].map((pct) => {
                const y = 14 + plotH * (1 - pct);
                return (
                  <g key={pct}>
                    <line x1={padL} y1={y} x2={w - 8} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-[#64748b] font-mono text-[10px]"
                    >
                      {Math.round(maxRtt * pct)}ms
                    </text>
                  </g>
                );
              })}
              {filtered.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#0037f5"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={polylinePoints}
                />
              )}
              {filtered.map((pt, i) => {
                const x =
                  padL + (filtered.length <= 1 ? plotW / 2 : (i / (filtered.length - 1)) * plotW);
                const y = 14 + plotH - (pt.latency_ms / maxRtt) * plotH;
                return (
                  <g key={pt.id}>
                    <circle cx={x} cy={y} r={4} fill="#0037f5" stroke="#ffffff" strokeWidth={1.5} />
                    <title>{`${pt.node_code}: ${pt.latency_ms}ms (${pt.health}) @ ${new Date(
                      pt.recorded_at,
                    ).toLocaleTimeString()}`}</title>
                  </g>
                );
              })}
            </svg>
          )}
        </div>
      </div>

      <div className="mt-4 space-y-2.5 border-t border-[#e2e8f0] pt-4">
        <p className="text-xs font-bold uppercase tracking-wide text-[#475569]">
          Bandwidth Allocation by Tier
        </p>
        {quotaByPlan.length === 0 ? (
          <p className="text-xs text-[#64748b]">No provisioned subscriptions yet.</p>
        ) : (
          quotaByPlan.map((p) => {
            const pct = p.quota_gb > 0 ? Math.min(100, Math.round((p.used_gb / p.quota_gb) * 100)) : 0;
            return (
              <div key={p.plan} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-bold uppercase text-[#0f172a]">
                    {p.plan} ({p.accounts} accts)
                  </span>
                  <span className="tabular-mono text-[#475569]">
                    {p.used_gb.toFixed(2)} GB / {p.quota_gb.toFixed(1)} GB ({pct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#e2e8f0]">
                  <div
                    className="h-full rounded-full bg-[#0037f5]"
                    style={{ width: `${Math.max(2, pct)}%` }}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export function ServerResourceMeters({
  nodes,
  marzbanStats,
}: {
  nodes: NodeStatusItem[];
  marzbanStats: AdminOverviewResponse["marzban_stats"];
}) {
  const telemetryNodes = nodes.filter(
    (n) =>
      n.code === "beto-lab" ||
      n.cpu_load_pct !== null ||
      n.ram_total_mb !== null ||
      n.disk_total_gb !== null,
  );

  return (
    <div className="cloud-panel space-y-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e2e8f0] pb-4">
        <div>
          <h3 className="text-base font-bold text-[#0f172a] sm:text-lg">
            Server Hardware &amp; Marzban Engine Telemetry
          </h3>
          <p className="mt-0.5 text-xs text-[#475569]">
            Live local Marzban resources paired with initial owner VPS baseline (beto / alberd-pg)
          </p>
        </div>
        {marzbanStats && (
          <span className="rounded-[4px] border border-[#bfdbfe] bg-[#eef2ff] px-3 py-1 font-mono text-xs font-bold text-[#0037f5]">
            Marzban {marzbanStats.version} · {marzbanStats.users_active}/{marzbanStats.total_user} active
          </span>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {telemetryNodes.map((n) => {
          const ramPct =
            n.ram_total_mb && n.ram_used_mb != null
              ? Math.round((n.ram_used_mb / n.ram_total_mb) * 100)
              : 0;
          const diskPct =
            n.disk_total_gb && n.disk_used_gb != null
              ? Math.round((n.disk_used_gb / n.disk_total_gb) * 100)
              : 0;
          const cpuPct = Math.min(100, Math.round(n.cpu_load_pct ?? 0));

          return (
            <div key={n.code} className="rounded-xl border border-[#cbd5e1] bg-[#f8fafc] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-xs font-bold text-[#0037f5]">{n.code}</p>
                  <p className="text-sm font-bold text-[#0f172a]">{n.name}</p>
                  {n.uptime_label && (
                    <p className="mt-0.5 font-mono text-[11px] text-[#475569]">{n.uptime_label}</p>
                  )}
                </div>
                <span className="tabular-mono rounded border border-[#cbd5e1] bg-white px-2.5 py-1 text-xs font-bold text-[#0f172a]">
                  {n.probe_latency_ms ?? n.baseline_rtt_ms} ms
                </span>
              </div>

              <div className="mt-4 space-y-2.5 text-xs">
                <div>
                  <div className="flex justify-between font-medium text-[#334155]">
                    <span>CPU ({n.cpu_cores || 1} cores)</span>
                    <span className="tabular-mono">{cpuPct}%</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#e2e8f0]">
                    <div className="h-full bg-[#0037f5]" style={{ width: `${Math.max(3, cpuPct)}%` }} />
                  </div>
                </div>

                {n.ram_total_mb && (
                  <div>
                    <div className="flex justify-between font-medium text-[#334155]">
                      <span>RAM</span>
                      <span className="tabular-mono">
                        {((n.ram_used_mb || 0) / 1024).toFixed(2)} / {(n.ram_total_mb / 1024).toFixed(2)} GB ({ramPct}%)
                      </span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#e2e8f0]">
                      <div className="h-full bg-[#0037f5]" style={{ width: `${Math.max(3, ramPct)}%` }} />
                    </div>
                  </div>
                )}

                {n.disk_total_gb && (
                  <div>
                    <div className="flex justify-between font-medium text-[#334155]">
                      <span>Disk Root</span>
                      <span
                        className={`tabular-mono font-bold ${
                          diskPct >= 85 ? "text-[#b91c1c]" : "text-[#0f172a]"
                        }`}
                      >
                        {n.disk_used_gb} / {n.disk_total_gb} GB ({diskPct}%)
                        {diskPct >= 85 ? " · Low Space" : ""}
                      </span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#e2e8f0]">
                      <div
                        className={`h-full ${diskPct >= 85 ? "bg-[#b91c1c]" : "bg-[#0f172a]"}`}
                        style={{ width: `${Math.max(4, diskPct)}%` }}
                      />
                    </div>
                  </div>
                )}

                {((n.rx_bytes || 0) > 0 || (n.tx_bytes || 0) > 0) && (
                  <div className="flex justify-between border-t border-[#e2e8f0] pt-2 font-mono text-[11px] text-[#475569]">
                    <span>RX: {formatBytesToGb(n.rx_bytes || 0)}</span>
                    <span>TX: {formatBytesToGb(n.tx_bytes || 0)}</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
