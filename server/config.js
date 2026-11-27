import { resolve } from "node:path";
export function config(env = process.env) {
  const port = Number(env.PORT ?? 3000);
  const dir = (env.LOG_DIR ?? "logs").trim();
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw Error("PORT має бути цілим числом від 1 до 65535");
  if (!dir || dir.includes("\0")) throw Error("Перевір LOG_DIR");
  return { port, dir: resolve(dir) };
}
