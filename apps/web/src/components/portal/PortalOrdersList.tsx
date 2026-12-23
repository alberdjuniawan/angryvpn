import { formatIdr, type OrderSummary } from "@/lib/api";

interface PortalOrdersListProps {
  orders: OrderSummary[];
  proofMap: Record<string, string>;
  submitting: boolean;
  onProofChange: (orderCode: string, value: string) => void;
  onSubmitProof: (orderCode: string) => void;
}

export function PortalOrdersList({
  orders,
  proofMap,
  submitting,
  onProofChange,
  onSubmitProof,
}: PortalOrdersListProps) {
  return (
    <section aria-labelledby="orders-heading" className="space-y-4">
      <h2 id="orders-heading" className="text-xl font-bold text-[#0f172a] sm:text-2xl">
        Order History ({orders.length})
      </h2>

      {orders.length === 0 ? (
        <div className="cloud-panel p-6 text-sm text-[#475569]">
          No paid order history yet.
        </div>
      ) : (
        <div className="grid gap-4">
          {orders.map((ord) => (
            <div
              key={ord.id}
              className="cloud-panel flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center"
            >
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
                    onChange={(e) => onProofChange(ord.order_code, e.target.value)}
                    placeholder="QRIS / transfer reference"
                    className="min-h-11 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 font-mono text-xs text-[#0f172a] placeholder:text-[#475569]"
                  />
                  <button
                    type="button"
                    onClick={() => onSubmitProof(ord.order_code)}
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
  );
}
