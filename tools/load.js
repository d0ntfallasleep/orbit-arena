// Локальний тест: окремий дочірній сервер, максимум 16 кімнат по 8 місць.
import { fork } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { setTimeout as sleep } from "node:timers/promises";
import { WebSocket } from "ws";
import { encode } from "../shared/codec.ts";
const port = 3087;
const base = `http://127.0.0.1:${port}`;
const dir = await mkdtemp(`${tmpdir()}/orbit-load-`);
const server = fork("server/main.ts", [], {
  env: {
    ...process.env,
    PORT: String(port),
    LOG_DIR: dir,
    MAX_PER_IP: "128",
    BENCH_SEED: "123",
  },
  silent: true,
});
const stopped = once(server, "exit");
try {
  for (let i = 0; i < 60; i++) {
    if (server.exitCode !== null) throw Error("server failed");
    if (
      await fetch(`${base}/health`).then(
        (r) => r.ok,
        () => false,
      )
    )
      break;
    await sleep(100);
  }
  for (const n of [8, 32, 64, 128]) {
    const clients = [];
    let bytes = 0;
    try {
      for (let i = 0; i < n / 8; i++) {
        const room = await (
          await fetch(`${base}/api/rooms`, {
            method: "POST",
            body: JSON.stringify({ name: `Load ${i}`, arena: "orbit" }),
          })
        ).json();
        await Promise.all(
          Array.from({ length: 8 }, async (_, j) => {
            const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, {
              origin: "http://localhost:3000",
            });
            clients.push(ws);
            await once(ws, "open");
            const ready = new Promise((ok, bad) => {
              ws.once("close", () => bad(Error("join failed")));
              ws.on("message", (data, binary) => {
                if (binary) bytes += data.length;
                else if (JSON.parse(data).type === "welcome") ok();
              });
            });
            ws.send(
              JSON.stringify({
                v: 0,
                type: "join",
                name: `B${j}`,
                room: room.id,
                codec: "binary",
              }),
            );
            await ready;
          }),
        );
      }
      let seq = 0;
      const timer = setInterval(() => {
        seq++;
        const buffer = encode({
          type: "input",
          v: 1,
          seq,
          turn: seq % 60 < 30 ? 1 : -1,
          thrust: true,
          fire: true,
        });
        for (const ws of clients) if (ws.readyState === 1) ws.send(buffer);
      }, 1000 / 30);
      try {
        await sleep(2000);
        const stats = async () =>
          await (await fetch(`${base}/api/performance`)).json();
        const a = await stats();
        bytes = 0;
        const start = performance.now();
        await sleep(8000);
        const b = await stats();
        const seconds = (performance.now() - start) / 1000;
        if (clients.some((ws) => ws.readyState !== 1))
          throw Error("client disconnected");
        const rows = b.rooms.map((room) =>
          room.samples.slice(a.rooms.find((r) => r.id === room.id).tick),
        );
        const sum = Array.from(
          { length: Math.min(...rows.map((r) => r.length)) },
          (_, i) => rows.reduce((v, r) => v + r[i], 0),
        );
        const p99 = (arr) =>
          arr.sort((x, y) => x - y)[Math.ceil(arr.length * 0.99) - 1];
        const active = b.elu.active - a.elu.active;
        const idle = b.elu.idle - a.elu.idle;
        console.log(
          JSON.stringify({
            n,
            roomP99: p99(rows.flat()),
            totalP99: p99(sum),
            wallP99: p99(
              b.windows
                .filter(
                  ([i]) =>
                    i > Math.floor((a.now * 30) / 1000) &&
                    i < Math.floor((b.now * 30) / 1000),
                )
                .map(([, ms]) => ms),
            ),
            maxRoom: Math.max(...rows.flat()),
            elu: active / (active + idle),
            rssMiB: b.rss / 1048576,
            bytesPerSecond: bytes / seconds,
          }),
        );
      } finally {
        clearInterval(timer);
      }
    } finally {
      await Promise.all(
        clients.map(async (s) => {
          if (s.readyState === 3) return;
          const closed = once(s, "close");
          s.close();
          await closed;
        }),
      );
    }
  }
} finally {
  server.kill("SIGTERM");
  await stopped;
  await rm(dir, { recursive: true, force: true });
}
