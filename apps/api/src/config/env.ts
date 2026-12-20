import fs from "node:fs";
import path from "node:path";

function resolvePolicyPath(): string {
  if (process.env.RUTE_PINTAR_POLICY_PATH) {
    return process.env.RUTE_PINTAR_POLICY_PATH;
  }
  const candidates = [
    path.resolve(process.cwd(), "config", "rute_pintar_policy.json"),
    path.resolve(process.cwd(), "../../infra/marzban/templates/rute_pintar_policy.json"),
    path.resolve(__dirname, "../../../infra/marzban/templates/rute_pintar_policy.json"),
    "/app/config/rute_pintar_policy.json",
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return candidates[0];
}

function normalizePostgresUrl(raw: string): string {
  return raw.replace(/^postgresql\+[a-z0-9_]+:\/\//i, "postgresql://");
}

const jwtSecret =
  process.env.JWT_SECRET ||
  process.env.ANGRYVPN_JWT_SECRET ||
  "local-dev-change-this-32-byte-secret-key-9f3a";

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT || 8080),
  appName: process.env.APP_NAME || "AngryVPN API",
  databaseUrl: normalizePostgresUrl(
    process.env.DATABASE_URL || "postgresql://angryvpn:angryvpn_local_dev_pw@localhost:5432/angryvpn",
  ),
  redisUrl: process.env.REDIS_URL || "",
  marzbanApiUrl: (process.env.MARZBAN_API_URL || "http://localhost:8000").replace(/\/+$/, ""),
  marzbanAdminUsername: process.env.MARZBAN_ADMIN_USERNAME || "angryadmin",
  marzbanAdminPassword: process.env.MARZBAN_ADMIN_PASSWORD || "angryadmin_local_dev_pw",
  marzbanSubBaseUrl: (process.env.MARZBAN_SUB_BASE_URL || "http://localhost:8000").replace(/\/+$/, ""),
  jwtSecret,
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || `${jwtSecret}::refresh`,
  accessTokenTtlSec: Number(process.env.JWT_ACCESS_TTL_SEC || 900),
  refreshTokenTtlDays: Number(process.env.JWT_REFRESH_TTL_DAYS || 7),
  adminApiKey: process.env.ANGRYVPN_ADMIN_API_KEY || "angryvpn-local-admin-key-dev-only",
  publicWebUrl: (process.env.ANGRYVPN_PUBLIC_WEB_URL || "http://localhost:3000").replace(/\/+$/, ""),
  rutePintarPolicyPath: resolvePolicyPath(),
  trialQuotaGb: Number(process.env.TRIAL_QUOTA_GB || 1),
  trialDurationDays: Number(process.env.TRIAL_DURATION_DAYS || 7),
  resellerCommissionRate: Number(process.env.RESELLER_COMMISSION_RATE || 0.15),
  corsOrigins: (process.env.CORS_ORIGINS || "http://localhost:3000,http://127.0.0.1:3000")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
  bootstrapAdminHandle: process.env.ANGRYVPN_ADMIN_HANDLE || "",
  bootstrapAdminPassword: process.env.ANGRYVPN_ADMIN_PASSWORD || "",
};
