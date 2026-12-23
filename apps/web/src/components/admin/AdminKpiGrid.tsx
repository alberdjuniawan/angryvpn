import { formatBytesToGb, formatIdr, type AdminOverviewResponse } from "@/lib/api";

export function AdminKpiGrid({ kpis }: { kpis: AdminOverviewResponse["kpis"] }) {
  return (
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
  );
}
