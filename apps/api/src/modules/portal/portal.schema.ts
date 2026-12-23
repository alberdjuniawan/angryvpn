import { z } from "zod";

export const trialSchema = z.object({
  display_name: z.string().trim().min(2).max(60),
  handle: z.string().trim().min(5).max(120),
  password: z.string().min(8).max(72),
  referral_code: z.string().trim().max(32).optional().nullable(),
});

export const orderCreateSchema = z.object({
  display_name: z.string().trim().min(2).max(60),
  handle: z.string().trim().min(5).max(120),
  password: z.string().min(8).max(72),
  tier: z.enum(["basic", "reguler"]),
  duration_months: z.union([z.literal(1), z.literal(3), z.literal(6), z.literal(12)]),
  device_count: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  payment_method: z.enum(["qris_umkm", "bank_transfer"]).default("qris_umkm"),
  referral_code: z.string().trim().max(32).optional().nullable(),
});

export const paymentProofSchema = z.object({
  payment_reference: z.string().trim().min(3).max(120),
});

export const addonOrderSchema = z.object({
  payment_method: z.enum(["qris_umkm", "bank_transfer"]).default("qris_umkm"),
});

export type TrialInput = z.infer<typeof trialSchema>;
export type OrderCreateInput = z.infer<typeof orderCreateSchema>;
