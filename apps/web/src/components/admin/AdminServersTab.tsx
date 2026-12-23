import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { NodeStatusItem } from "@/lib/api";

const PROTECTED_NODE_CODES = new Set([
  "lax-cmin2",
  "sg-entry-01",
  "tyo-entry-01",
  "jkt-exit-01",
  "beto-lab",
]);

export interface NewNodePayload {
  code: string;
  name: string;
  city: string;
  country: string;
  role: "entry" | "exit";
  host: string | null;
  probe_port: number | null;
  route_note: string;
}

interface AdminServersTabProps {
  nodes: NodeStatusItem[];
  loading: boolean;
  onToggleHealth: (code: string, health: "healthy" | "degraded" | "maintenance") => void;
  onToggleCommercial: (code: string, nextVal: boolean) => void;
  onProbeNode: (code: string) => void;
  onDeleteNode: (code: string) => void;
  onAddNode: (payload: NewNodePayload) => Promise<boolean>;
}

export function AdminServersTab({
  nodes,
  loading,
  onToggleHealth,
  onToggleCommercial,
  onProbeNode,
  onDeleteNode,
  onAddNode,
}: AdminServersTabProps) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("");
  const [host, setHost] = useState("");
  const [port, setPort] = useState("443");
  const [role, setRole] = useState<"entry" | "exit">("entry");
  const [note, setNote] = useState("");

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await onAddNode({
      code: code.trim().toLowerCase(),
      name: name.trim(),
      city: city.trim(),
      country: country.trim(),
      role,
      host: host.trim() || null,
      probe_port: port ? Number(port) : null,
      route_note: note.trim() || "Added from AngryVPN operator console",
    });
    if (ok) {
      setCode("");
      setName("");
      setCity("");
      setCountry("");
      setHost("");
      setNote("");
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        {nodes.map((node) => (
          <div key={node.code} className="cloud-panel flex flex-col justify-between gap-4 p-5">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-base font-bold text-[#0f172a]">{node.name}</p>
                  <p className="font-mono text-xs text-[#475569]">
                    {node.code} · {node.city}, {node.country} ({node.role})
                  </p>
                </div>
                <span className="tabular-mono rounded border border-[#bfdbfe] bg-[#eef2ff] px-2.5 py-1 text-xs font-bold text-[#0037f5]">
                  {node.probe_latency_ms ?? node.baseline_rtt_ms} ms
                </span>
              </div>

              <p className="mt-2 text-xs text-[#475569]">{node.route_note}</p>
              {node.host && (
                <p className="mt-1 font-mono text-xs text-[#0f172a]">
                  Probe endpoint: {node.host}:{node.probe_port || 443}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e2e8f0] pt-3">
              <div className="flex flex-wrap gap-1.5">
                {(["healthy", "degraded", "maintenance"] as const).map((health) => (
                  <button
                    key={health}
                    type="button"
                    disabled={loading}
                    onClick={() => onToggleHealth(node.code, health)}
                    className={`min-h-8 rounded border px-2.5 font-mono text-[11px] ${
                      node.health === health
                        ? "border-[#0037f5] bg-[#0037f5] font-semibold text-white"
                        : "border-[#cbd5e1] bg-[#f8fafc] text-[#475569]"
                    }`}
                  >
                    {health}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => onToggleCommercial(node.code, !node.is_commercial_allowed)}
                  className={`min-h-8 rounded border px-2.5 text-xs font-semibold ${
                    node.is_commercial_allowed
                      ? "border-[#0f172a] bg-[#0f172a] text-white"
                      : "border-[#cbd5e1] bg-white text-[#475569]"
                  }`}
                >
                  {node.is_commercial_allowed ? "Commercial" : "Lab Only"}
                </button>

                {node.host && node.probe_port && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => onProbeNode(node.code)}
                    className="min-h-8 rounded border border-[#0037f5] bg-white px-2.5 text-xs font-bold text-[#0037f5] hover:bg-[#eef2ff]"
                  >
                    Probe TCP
                  </button>
                )}

                {!PROTECTED_NODE_CODES.has(node.code) && (
                  <button
                    type="button"
                    disabled={loading}
                    aria-label={`Delete ${node.code}`}
                    onClick={() => onDeleteNode(node.code)}
                    className="inline-flex min-h-8 min-w-8 items-center justify-center rounded border border-[#cbd5e1] text-[#b91c1c] hover:bg-[#fef2f2]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="cloud-panel space-y-4 p-6">
        <h3 className="flex items-center gap-2 text-lg font-bold text-[#0f172a]">
          <Plus className="h-5 w-5 text-[#0037f5]" />
          <span>Add VPS Gateway Server</span>
        </h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="text"
            required
            placeholder="Code (e.g. hkg-cn2-01)"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="min-h-11 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 font-mono text-sm text-[#0f172a]"
          />
          <input
            type="text"
            required
            placeholder="Display Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="min-h-11 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 text-sm text-[#0f172a]"
          />
          <input
            type="text"
            required
            placeholder="City"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="min-h-11 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 text-sm text-[#0f172a]"
          />
          <input
            type="text"
            required
            placeholder="Country"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="min-h-11 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 text-sm text-[#0f172a]"
          />
          <input
            type="text"
            placeholder="TCP Host / IP (optional)"
            value={host}
            onChange={(e) => setHost(e.target.value)}
            className="min-h-11 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 font-mono text-sm text-[#0f172a]"
          />
          <input
            type="number"
            placeholder="TCP Port (443)"
            value={port}
            onChange={(e) => setPort(e.target.value)}
            className="min-h-11 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 font-mono text-sm text-[#0f172a]"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as "entry" | "exit")}
            className="min-h-11 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 text-sm text-[#0f172a]"
          >
            <option value="entry">Entry Node</option>
            <option value="exit">Exit Node</option>
          </select>
          <input
            type="text"
            placeholder="Routing Note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="min-h-11 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 text-sm text-[#0f172a]"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="btn-l2r btn-l2r-crimson inline-flex min-h-11 items-center gap-2 rounded-md px-5 text-sm font-bold"
        >
          Save Server Node
        </button>
      </form>
    </div>
  );
}
