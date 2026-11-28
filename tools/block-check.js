import assert from "node:assert/strict";
import { fork, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WebSocket } from "ws";
const dir = await mkdtemp(join(tmpdir(), "orbit-block-"));
const proc = fork("server/main.ts", [], {
  silent: true,
  env: { ...process.env, PORT: "4388", LOG_DIR: dir, DEMO_BLOCK: "1" },
});
try {
  await once(proc.stdout, "data");
  const socket = new WebSocket("ws://127.0.0.1:4388/ws", {
    origin: "http://localhost:3000",
  });
  await once(socket, "open");
  socket.send(JSON.stringify({ v: 0, type: "join", name: "A", room: "orbit" }));
  await once(socket, "message");
  async function chat() {
    const t = performance.now();
    socket.send(JSON.stringify({ v: 0, type: "chat", text: "ping" }));
    await once(socket, "message");
    return Math.round(performance.now() - t);
  }
  console.log("Звичайний чат, мс:", await chat());
  const blocked = once(proc, "message");
  const slow = fetch("http://127.0.0.1:4388/api/slow");
  await blocked;
  console.log("Чат під час блокування, мс:", await chat());
  await slow;
  const closed = once(socket, "close");
  const exited = once(proc, "exit");
  proc.kill("SIGTERM");
  assert.equal((await closed)[0], 1001);
  assert.equal((await exited)[0], 0);
  for (const handler of [false, true]) {
    const code = `const e=new (require('node:events').EventEmitter)();${handler ? "e.on('error',x=>console.error(x.message));" : ""}e.emit('error',Error('demo'));`;
    const run = spawnSync(process.execPath, ["-e", code], { encoding: "utf8" });
    console.log(
      handler ? "Зі слухачем" : "Без слухача",
      run.status,
      run.stderr.trim().split("\n").slice(0, 4).join("\n"),
    );
  }
} finally {
  if (proc.exitCode === null) proc.kill();
  await rm(dir, { recursive: true, force: true });
}
