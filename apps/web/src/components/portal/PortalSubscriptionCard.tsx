import { Check, Copy } from "lucide-react";
import { API_BASE_URL, formatBytesToGb, type SubscriptionSummary } from "@/lib/api";

export type QrMode = "clash" | "v2rayng" | "sub" | "first_link";

interface PortalSubscriptionCardProps {
  sub: SubscriptionSummary;
  qrMode: QrMode;
  copiedKey: string | null;
  onQrModeChange: (mode: QrMode) => void;
  onCopy: (key: string, value: string) => void;
}

const QR_MODES: ReadonlyArray<[QrMode, string]> = [
  ["clash", "Primary Profile"],
  ["v2rayng", "v2rayNG"],
  ["sub", "Universal"],
  ["first_link", "First Node"],
];

export function PortalSubscriptionCard({
  sub,
  qrMode,
  copiedKey,
  onQrModeChange,
  onCopy,
}: PortalSubscriptionCardProps) {
  const pct = sub.total_quota_bytes
    ? Math.min(100, Math.round((sub.used_bytes / sub.total_quota_bytes) * 100))
    : 0;

  const profileRows = [
    { k: `clash-${sub.id}`, l: "Primary Profile Clash / Hiddify", u: `${API_BASE_URL}${sub.clash_yaml_url}` },
    { k: `v2-${sub.id}`, l: "v2rayNG Split Route Rules", u: `${API_BASE_URL}${sub.v2rayng_rules_url}` },
    { k: `sr-${sub.id}`, l: "Shadowrocket Config (iPhone/iPad)", u: `${API_BASE_URL}${sub.shadowrocket_conf_url}` },
    { k: `raw-${sub.id}`, l: "Universal Subscription Link", u: `${API_BASE_URL}${sub.angry_sub_url}` },
  ];

  return (
    <div className="cloud-panel grid gap-6 p-5 sm:p-6 lg:grid-cols-[1.2fr_0.8fr]">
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
          {profileRows.map((row) => (
            <button
              key={row.k}
              type="button"
              onClick={() => onCopy(row.k, row.u)}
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
          {QR_MODES.map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => onQrModeChange(mode)}
              aria-pressed={qrMode === mode}
              className={`min-h-9 rounded px-2.5 py-1 text-[11px] font-semibold ${
                qrMode === mode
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
}
