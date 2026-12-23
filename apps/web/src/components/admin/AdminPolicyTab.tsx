import type { FormEvent } from "react";
import { Play } from "lucide-react";
import type { AdminOverviewResponse } from "@/lib/api";

interface AdminPolicyTabProps {
  cfgDraft: AdminOverviewResponse["config"];
  loading: boolean;
  onChange: (next: AdminOverviewResponse["config"]) => void;
  onSubmit: (e: FormEvent) => void;
  onRunAutomation: () => void;
}

export function AdminPolicyTab({
  cfgDraft,
  loading,
  onChange,
  onSubmit,
  onRunAutomation,
}: AdminPolicyTabProps) {
  return (
    <form onSubmit={onSubmit} className="cloud-panel space-y-6 p-6 sm:p-7">
      <div>
        <h2 className="text-xl font-bold text-[#0f172a]">
          VPN Policy &amp; Scheduled Automation
        </h2>
        <p className="mt-1 text-sm text-[#475569]">
          Changes persist in PostgreSQL and apply dynamically to trials, reseller payouts, and background workers.
        </p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="cfg-trial-gb" className="block text-xs font-bold text-[#0f172a]">
            Trial Quota (GB)
          </label>
          <input
            id="cfg-trial-gb"
            type="number"
            min={1}
            max={50}
            value={cfgDraft.trial_quota_gb}
            onChange={(e) => onChange({ ...cfgDraft, trial_quota_gb: Number(e.target.value) })}
            className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 font-mono text-sm text-[#0f172a]"
          />
        </div>
        <div>
          <label htmlFor="cfg-trial-days" className="block text-xs font-bold text-[#0f172a]">
            Trial Duration (Days)
          </label>
          <input
            id="cfg-trial-days"
            type="number"
            min={1}
            max={90}
            value={cfgDraft.trial_duration_days}
            onChange={(e) => onChange({ ...cfgDraft, trial_duration_days: Number(e.target.value) })}
            className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 font-mono text-sm text-[#0f172a]"
          />
        </div>
        <div>
          <label htmlFor="cfg-comm" className="block text-xs font-bold text-[#0f172a]">
            Reseller Commission (%)
          </label>
          <input
            id="cfg-comm"
            type="number"
            min={0}
            max={50}
            value={cfgDraft.reseller_commission_pct}
            onChange={(e) => onChange({ ...cfgDraft, reseller_commission_pct: Number(e.target.value) })}
            className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 font-mono text-sm text-[#0f172a]"
          />
        </div>
        <div>
          <label htmlFor="cfg-probe-int" className="block text-xs font-bold text-[#0f172a]">
            Probe Interval (Sec)
          </label>
          <input
            id="cfg-probe-int"
            type="number"
            min={30}
            max={3600}
            value={cfgDraft.probe_interval_sec}
            onChange={(e) => onChange({ ...cfgDraft, probe_interval_sec: Number(e.target.value) })}
            className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 font-mono text-sm text-[#0f172a]"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-[#cbd5e1] bg-[#f8fafc] px-4 py-3 text-sm font-semibold text-[#0f172a]">
          <input
            type="checkbox"
            checked={cfgDraft.auto_expire_enabled}
            onChange={(e) => onChange({ ...cfgDraft, auto_expire_enabled: e.target.checked })}
            className="h-4 w-4 accent-[#0037f5]"
          />
          <span>Auto-Expire Overdue Subs</span>
        </label>
        <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-[#cbd5e1] bg-[#f8fafc] px-4 py-3 text-sm font-semibold text-[#0f172a]">
          <input
            type="checkbox"
            checked={cfgDraft.auto_probe_enabled}
            onChange={(e) => onChange({ ...cfgDraft, auto_probe_enabled: e.target.checked })}
            className="h-4 w-4 accent-[#0037f5]"
          />
          <span>Auto-Probe TCP Gateways</span>
        </label>
        <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-[#cbd5e1] bg-[#f8fafc] px-4 py-3 text-sm font-semibold text-[#0f172a]">
          <input
            type="checkbox"
            checked={cfgDraft.maintenance_mode}
            onChange={(e) => onChange({ ...cfgDraft, maintenance_mode: e.target.checked })}
            className="h-4 w-4 accent-[#b91c1c]"
          />
          <span>Pause New Trial Signups</span>
        </label>
      </div>

      <div>
        <label htmlFor="cfg-announce" className="block text-xs font-bold text-[#0f172a]">
          Operator Announcement Note
        </label>
        <input
          id="cfg-announce"
          type="text"
          value={cfgDraft.announcement_text}
          onChange={(e) => onChange({ ...cfgDraft, announcement_text: e.target.value })}
          className="mt-1.5 min-h-11 w-full rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3.5 text-sm text-[#0f172a]"
        />
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={loading}
          className="btn-l2r btn-l2r-crimson inline-flex min-h-11 items-center rounded-md px-6 text-sm font-bold"
        >
          Save VPN Policy Settings
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={onRunAutomation}
          className="btn-l2r btn-l2r-sky inline-flex min-h-11 items-center gap-2 rounded-md px-5 text-sm font-semibold"
        >
          <Play className="h-4 w-4" aria-hidden="true" />
          <span>Run Sync &amp; Probe Cycle Now</span>
        </button>
      </div>
    </form>
  );
}
