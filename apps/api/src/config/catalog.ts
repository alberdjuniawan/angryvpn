import { badRequest } from "../lib/errors";

export type TierCode = "basic" | "reguler";
export type DurationMonths = 1 | 3 | 6 | 12;

export interface PlanOption {
  tier: TierCode;
  tier_label: string;
  duration_months: DurationMonths;
  device_count: number;
  quota_per_device_gb: number;
  total_quota_gb: number;
  duration_days: number;
  price_idr: number;
  monthly_effective_idr: number;
  reseller_commission_idr: number;
}

export interface TierMetadata {
  label: string;
  quota_per_device_gb: number;
  allowed_devices: number[];
  addon_50gb_idr: number;
  summary: string;
}

export const TIER_META: Record<TierCode, TierMetadata> = {
  basic: {
    label: "Basic",
    quota_per_device_gb: 50,
    allowed_devices: [1, 2],
    addon_50gb_idr: 15_000,
    summary: "Cocok untuk WhatsApp, Instagram, Google Scholar, ChatGPT, dan m-banking.",
  },
  reguler: {
    label: "Reguler",
    quota_per_device_gb: 80,
    allowed_devices: [2, 3],
    addon_50gb_idr: 20_000,
    summary: "Untuk streaming YouTube, TikTok global, kelas daring, dan dua hingga tiga perangkat.",
  },
};

const PLAN_MATRIX: Array<{ tier: TierCode; durationMonths: DurationMonths; deviceCount: number; priceIdr: number }> = [
  { tier: "basic", durationMonths: 1, deviceCount: 1, priceIdr: 49_000 },
  { tier: "basic", durationMonths: 1, deviceCount: 2, priceIdr: 65_000 },
  { tier: "basic", durationMonths: 3, deviceCount: 1, priceIdr: 135_000 },
  { tier: "basic", durationMonths: 3, deviceCount: 2, priceIdr: 175_000 },
  { tier: "basic", durationMonths: 6, deviceCount: 1, priceIdr: 249_000 },
  { tier: "basic", durationMonths: 6, deviceCount: 2, priceIdr: 319_000 },
  { tier: "basic", durationMonths: 12, deviceCount: 1, priceIdr: 439_000 },
  { tier: "basic", durationMonths: 12, deviceCount: 2, priceIdr: 549_000 },
  { tier: "reguler", durationMonths: 1, deviceCount: 2, priceIdr: 79_000 },
  { tier: "reguler", durationMonths: 1, deviceCount: 3, priceIdr: 99_000 },
  { tier: "reguler", durationMonths: 3, deviceCount: 2, priceIdr: 215_000 },
  { tier: "reguler", durationMonths: 3, deviceCount: 3, priceIdr: 269_000 },
  { tier: "reguler", durationMonths: 6, deviceCount: 2, priceIdr: 389_000 },
  { tier: "reguler", durationMonths: 6, deviceCount: 3, priceIdr: 489_000 },
  { tier: "reguler", durationMonths: 12, deviceCount: 2, priceIdr: 689_000 },
  { tier: "reguler", durationMonths: 12, deviceCount: 3, priceIdr: 859_000 },
];

export function resolvePlan(tier: TierCode, durationMonths: number, deviceCount: number): PlanOption {
  const row = PLAN_MATRIX.find(
    (item) => item.tier === tier && item.durationMonths === durationMonths && item.deviceCount === deviceCount,
  );
  if (!row) {
    throw badRequest(
      `Kombinasi paket tidak tersedia: tier=${tier}, durasi=${durationMonths}, perangkat=${deviceCount}`,
    );
  }
  const meta = TIER_META[tier];
  return {
    tier,
    tier_label: meta.label,
    duration_months: row.durationMonths,
    device_count: row.deviceCount,
    quota_per_device_gb: meta.quota_per_device_gb,
    total_quota_gb: meta.quota_per_device_gb * row.deviceCount,
    duration_days: row.durationMonths * 30,
    price_idr: row.priceIdr,
    monthly_effective_idr: Math.round(row.priceIdr / row.durationMonths),
    reseller_commission_idr: Math.round(row.priceIdr * 0.15),
  };
}

export function listCatalog() {
  return {
    tiers: TIER_META,
    trial: { quota_gb: 1, duration_days: 7, device_count: 1, price_idr: 0 },
    options: PLAN_MATRIX.map((row) => {
      const p = resolvePlan(row.tier, row.durationMonths, row.deviceCount);
      return {
        tier: p.tier,
        tier_label: p.tier_label,
        duration_months: p.duration_months,
        device_count: p.device_count,
        quota_per_device_gb: p.quota_per_device_gb,
        total_quota_gb: p.total_quota_gb,
        price_idr: p.price_idr,
        monthly_effective_idr: p.monthly_effective_idr,
      };
    }),
  };
}
