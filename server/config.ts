import { resolve } from "node:path";
import { z } from "zod";
const envSchema = z.object({
  ALLOWED_ORIGINS: z
    .string()
    .default(
      "http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173",
    )
    .transform((s) => s.split(",").map((v) => v.trim()))
    .pipe(
      z
        .array(
          z.url().refine((v) => /^https?:/.test(v) && new URL(v).origin === v),
        )
        .min(1),
    ),
  MAX_PER_IP: z.coerce.number().int().positive().default(16),
  MAX_ROOMS: z.coerce.number().int().min(2).max(32).default(32),
  MAX_PLAYERS: z.coerce.number().int().min(1).max(8).default(8),
  LOG_LEVEL: z
    .enum(["debug", "info", "warn", "error", "fatal"])
    .default("info"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_DIR: z
    .string()
    .trim()
    .min(1)
    .refine((s) => !s.includes("\0"))
    .default("logs"),
});
export type ServerConfig = { port: number; dir: string };
export function config(env: unknown = process.env) {
  const value = envSchema.parse(env);
  return {
    origins: value.ALLOWED_ORIGINS,
    perIp: value.MAX_PER_IP,
    rooms: value.MAX_ROOMS,
    players: value.MAX_PLAYERS,
    level: value.LOG_LEVEL,
    port: value.PORT,
    dir: resolve(value.LOG_DIR),
  };
}
