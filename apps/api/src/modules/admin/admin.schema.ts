import { z } from "zod";

export const nodeCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3)
    .max(32)
    .regex(/^[a-z0-9-]+$/, "Node code must use lowercase letters, digits, or hyphens"),
  name: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(48),
  country: z.string().trim().min(2).max(48),
  role: z.enum(["entry", "exit"]),
  protocols: z.array(z.string().trim().min(1)).min(1).max(8),
  route_note: z.string().trim().min(4).max(200),
  baseline_rtt_ms: z.number().int().min(1).max(2000).default(50),
  is_active: z.boolean().default(true),
  is_commercial_allowed: z.boolean().default(true),
  host: z.string().trim().max(160).nullable().optional(),
  probe_port: z.number().int().min(1).max(65535).nullable().optional(),
  cpu_cores: z.number().int().min(1).max(128).nullable().optional(),
  ram_total_mb: z.number().int().min(128).max(1048576).nullable().optional(),
  disk_total_gb: z.number().int().min(5).max(100000).nullable().optional(),
  disk_used_gb: z.number().int().min(0).max(100000).nullable().optional(),
  uptime_label: z.string().trim().max(120).nullable().optional(),
});

export const nodePatchSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  city: z.string().trim().min(2).max(48).optional(),
  country: z.string().trim().min(2).max(48).optional(),
  role: z.enum(["entry", "exit"]).optional(),
  protocols: z.array(z.string().trim().min(1)).min(1).max(8).optional(),
  route_note: z.string().trim().min(4).max(200).optional(),
  health: z.enum(["healthy", "degraded", "maintenance"]).optional(),
  probe_latency_ms: z.number().int().min(1).max(5000).nullable().optional(),
  is_active: z.boolean().optional(),
  is_commercial_allowed: z.boolean().optional(),
  host: z.string().trim().max(160).nullable().optional(),
  probe_port: z.number().int().min(1).max(65535).nullable().optional(),
  cpu_cores: z.number().int().min(1).max(128).nullable().optional(),
  cpu_load_pct: z.number().min(0).max(100).nullable().optional(),
  ram_total_mb: z.number().int().min(128).max(1048576).nullable().optional(),
  ram_used_mb: z.number().int().min(0).max(1048576).nullable().optional(),
  disk_total_gb: z.number().int().min(5).max(100000).nullable().optional(),
  disk_used_gb: z.number().int().min(0).max(100000).nullable().optional(),
  uptime_label: z.string().trim().max(120).nullable().optional(),
});

export const rolePatchSchema = z.object({
  role: z.enum(["USER", "RESELLER", "ADMIN"]),
});

export const configPatchSchema = z.object({
  trial_quota_gb: z.number().int().min(1).max(50).optional(),
  trial_duration_days: z.number().int().min(1).max(90).optional(),
  reseller_commission_pct: z.number().int().min(0).max(50).optional(),
  auto_expire_enabled: z.boolean().optional(),
  auto_probe_enabled: z.boolean().optional(),
  probe_interval_sec: z.number().int().min(30).max(3600).optional(),
  maintenance_mode: z.boolean().optional(),
  announcement_text: z.string().trim().max(240).optional(),
});

export const subPatchSchema = z.object({
  status: z.enum(["active", "disabled", "expired"]).optional(),
  add_quota_gb: z.number().int().min(1).max(500).optional(),
  extend_days: z.number().int().min(1).max(365).optional(),
});

export type NodeCreateInput = z.infer<typeof nodeCreateSchema>;
export type NodePatchInput = z.infer<typeof nodePatchSchema>;
export type ConfigPatchInput = z.infer<typeof configPatchSchema>;
export type SubPatchInput = z.infer<typeof subPatchSchema>;
