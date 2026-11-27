import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "vite";
import { config } from "../server/config.js";
if (existsSync(".env")) process.loadEnvFile(".env");
process.env.PORT = String(config().port);
const backend = spawn(process.execPath, ["server/main.js"], {
  stdio: "inherit",
});
const vite = await createServer({ root: "client" });
async function stop() {
  backend.kill("SIGTERM");
  await vite.close();
}
backend.on("exit", (code) => {
  process.exitCode = code ?? 0;
  vite.close();
});
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
try {
  await vite.listen();
  vite.printUrls();
} catch (e) {
  await stop();
  throw e;
}
