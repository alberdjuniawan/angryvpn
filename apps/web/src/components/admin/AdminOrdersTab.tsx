import { formatBytesToGb, formatIdr, type AdminOverviewResponse } from "@/lib/api";

interface AdminOrdersTabProps {
  overview: AdminOverviewResponse;
  loading: boolean;
  onApprove: (orderCode: string) => void;
  onCancel: (orderCode: string) => void;
  onSubAction: (
    subId: string,
    patch: { status?: "active" | "disabled"; add_quota_gb?: number; extend_days?: number },
    label: string,
  ) => void;
  onRoleChange: (customerId: string, role: "USER" | "RESELLER" | "ADMIN") => void;
}

export function AdminOrdersTab({
  overview,
  loading,
  onApprove,
  onCancel,
  onSubAction,
  onRoleChange,
}: AdminOrdersTabProps) {
  return (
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
                            onClick={() => onApprove(ord.order_code)}
                            disabled={loading}
                            className="min-h-9 rounded bg-[#0037f5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1e40af]"
                          >
                            Approve Paid
                          </button>
                          <button
                            type="button"
                            onClick={() => onCancel(ord.order_code)}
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
                        onClick={() => onSubAction(sub.id, { add_quota_gb: 10 }, "+10 GB")}
                        className="min-h-8 rounded border border-[#cbd5e1] bg-[#f8fafc] px-2.5 text-xs font-semibold text-[#0f172a] hover:border-[#0037f5]"
                      >
                        +10 GB
                      </button>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => onSubAction(sub.id, { extend_days: 30 }, "+30d")}
                        className="min-h-8 rounded border border-[#cbd5e1] bg-[#f8fafc] px-2.5 text-xs font-semibold text-[#0f172a] hover:border-[#0037f5]"
                      >
                        +30d
                      </button>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() =>
                          onSubAction(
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
                      {(["USER", "RESELLER", "ADMIN"] as const).map((role) => (
                        <button
                          key={role}
                          type="button"
                          disabled={loading}
                          onClick={() => onRoleChange(cust.id, role)}
                          className={`min-h-8 rounded border px-2.5 font-mono text-[11px] font-semibold ${
                            cust.role === role
                              ? "border-[#0037f5] bg-[#0037f5] text-white"
                              : "border-[#cbd5e1] bg-[#f8fafc] text-[#475569]"
                          }`}
                        >
                          {role}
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
  );
}
