import { z } from "zod";

export const routeQuerySchema = z.object({
  target: z.string().trim().min(1, "target wajib diisi").max(255),
});

export const qrQuerySchema = z.object({
  mode: z.enum(["clash", "v2rayng", "sub", "first_link"]).default("clash"),
});
