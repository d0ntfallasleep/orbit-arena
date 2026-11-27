import { resolve } from "node:path";
import { z } from "zod";
const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_DIR: z
    .string()
    .trim()
    .min(1)
    .refine((s) => !s.includes("\0"))
    .default("logs"),
});
export type ServerConfig = { port: number; dir: string };
export function config(env: unknown = process.env): ServerConfig {
  const value = envSchema.parse(env);
  return { port: value.PORT, dir: resolve(value.LOG_DIR) };
}
