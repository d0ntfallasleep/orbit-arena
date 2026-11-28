import { createReadStream } from "node:fs";
import { mkdir, stat } from "node:fs/promises";
import { createServer } from "node:http";
import type { ServerResponse } from "node:http";
import { extname, join } from "node:path";
import { performance } from "node:perf_hooks";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { newRoom } from "@orbit/shared/protocol.ts";
import { config } from "./config.ts";
import { Match } from "./match.ts";
import { log, metrics, settings } from "./ops.ts";
import { RoomManager } from "./rooms.ts";
import { stepWindows } from "./tick-cost.ts";
import { sockets } from "./ws.ts";
const { port, dir } = config();
await mkdir(dir, { recursive: true });
const manager = new RoomManager(dir);
manager.create("Низька орбіта", "orbit", "orbit");
manager.create("Пояс астероїдів", "belt", "belt");
const root = fileURLToPath(new URL("../client/dist/", import.meta.url));
const mime: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".wav": "audio/wav",
  ".ndjson": "application/x-ndjson",
};
function json(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}
async function file(res: ServerResponse, path: string) {
  const info = await stat(path);
  if (!info.isFile()) return json(res, 404, { error: "not found" });
  res.writeHead(200, {
    "content-type": mime[extname(path)] ?? "application/octet-stream",
    "content-length": info.size,
  });
  if (!info.size) return res.end();
  await pipeline(createReadStream(path, { end: info.size - 1 }), res);
}
const server = createServer(async (req, res) => {
  try {
    let path: string;
    try {
      path = decodeURIComponent(req.url?.split("?")[0] ?? "");
    } catch {
      return json(res, 400, { error: "path" });
    }
    if (
      !path.startsWith("/") ||
      path.includes("\\") ||
      path.includes("\0") ||
      path.split("/").includes("..")
    )
      return json(res, 400, { error: "path" });
    if (req.method === "POST" && path === "/api/rooms") {
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 2048) return json(res, 413, { error: "body too large" });
        chunks.push(chunk);
      }
      let data: unknown;
      try {
        data = JSON.parse(Buffer.concat(chunks).toString());
      } catch {
        return json(res, 400, { error: "JSON" });
      }
      const checked = newRoom.safeParse(data);
      if (!checked.success) return json(res, 400, { error: "room" });
      if (manager.rooms.size >= settings.rooms)
        return json(res, 409, { error: "room limit" });
      return json(
        res,
        201,
        manager.create(checked.data.name, checked.data.arena).info(),
      );
    }
    const bots = /^\/api\/rooms\/([\w-]+)\/bots$/.exec(path);
    if (req.method === "POST" && bots?.[1]) {
      const room = manager.rooms.get(bots[1]);
      if (!room) return json(res, 404, { error: "room" });
      const count = Number(
        new URL(req.url ?? "/", "http://localhost").searchParams.get("count"),
      );
      if (!Number.isInteger(count) || count < 1 || count > 8)
        return json(res, 400, { error: "count 1..8" });
      room.match ??= new Match(room.arena);
      return json(res, 200, { bots: room.match.addBots(count) });
    }
    if (path === "/api/performance" && req.method === "GET")
      return json(res, 200, {
        windows: stepWindows(),
        now: performance.now(),
        rss: process.memoryUsage().rss,
        elu: performance.eventLoopUtilization(),
        rooms: [...manager.rooms.values()]
          .filter((r) => r.match)
          .map((r) => ({
            id: r.id,
            tick: r.match?.tick,
            samples: r.match?.samples.filter(Number.isFinite),
          })),
      });
    if (req.method !== "GET") return json(res, 405, { error: "method" });
    if (path === "/api/slow" && process.env.DEMO_BLOCK === "1") {
      process.send?.("blocking");
      const end = performance.now() + 300;
      while (performance.now() < end) {
        /* Дослід із методички. */
      }
      return json(res, 200, { blockedMs: 300 });
    }
    if (path === "/api/stats")
      return json(
        res,
        200,
        [...manager.rooms.values()]
          .filter((r) => r.match)
          .map((r) => ({
            room: r.id,
            tick: r.match?.tick,
            durationMs: r.match?.duration,
            jitterMs: r.match?.jitter,
          })),
      );
    if (path === "/metrics") return json(res, 200, metrics(manager));
    if (path === "/ready")
      return json(res, stopping ? 503 : 200, { ready: !stopping });
    if (path === "/health")
      return json(res, 200, { ok: true, sha: process.env.GIT_SHA ?? "local" });
    if (path === "/api/rooms")
      return json(
        res,
        200,
        [...manager.rooms.values()].map((r) => r.info()),
      );
    if (path.startsWith("/api/replays/")) {
      const id = path.slice("/api/replays/".length);
      if (!/^[a-zA-Z0-9-]{1,100}$/.test(id))
        return json(res, 400, { error: "id" });
      return await file(res, join(dir, `${id}.ndjson`));
    }
    if (path.startsWith("/api/")) return json(res, 404, { error: "endpoint" });
    await file(res, join(root, path === "/" ? "index.html" : path));
  } catch (e) {
    if (!res.destroyed && !res.headersSent)
      json(
        res,
        e instanceof Error && "code" in e && e.code === "ENOENT" ? 404 : 500,
        { error: "request failed" },
      );
    else res.destroy();
  }
});
const closeSockets = sockets(server, manager);
server.listen(port, () => log.info({ port }, "listening"));
let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  log.info("draining");
  const closed = new Promise<void>((resolve) => server.close(() => resolve()));
  await closeSockets();
  server.closeAllConnections();
  await closed;
  await manager.close();
  log.info("stopped");
}
process.on("uncaughtExceptionMonitor", (err) =>
  log.fatal({ err }, "uncaught exception"),
);
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
