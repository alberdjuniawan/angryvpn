import { z } from "zod";

export const loginSchema = z.object({
  handle: z.string().trim().min(3).max(120),
  password: z.string().min(1).max(72),
});

export const refreshBodySchema = z.object({
  refresh_token: z.string().min(1).optional(),
});
