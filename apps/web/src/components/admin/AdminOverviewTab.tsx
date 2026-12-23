import {
  QuotaAndLatencyCharts,
  RevenueBarChart,
  ServerResourceMeters,
} from "@/components/admin/AdminCharts";
import type { AdminOverviewResponse } from "@/lib/api";

export function AdminOverviewTab({ overview }: { overview: AdminOverviewResponse }) {
  return (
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
  );
}
