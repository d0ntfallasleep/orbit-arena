import assert from "node:assert/strict";
// Інтеграційна перевірка запускає власний локальний процес.
import { fork } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { WebSocket } from "ws";
const dir = await mkdtemp(`${tmpdir()}/orbit-service-`);
const port = 3988;
const base = `http://127.0.0.1:${port}`;
const child = fork("server/main.ts", [], {
  env: {
    ...process.env,
    PORT: String(port),
    LOG_DIR: dir,
    GIT_SHA: "probe",
    MAX_PER_IP: "2",
    ALLOWED_ORIGINS: base,
  },
  silent: true,
});
child.stdout.resume();
child.stderr.resume();
const done = once(child, "exit");
const socket = (origin = base) =>
  new WebSocket(`ws://127.0.0.1:${port}/ws`, { origin });
async function denied(origin) {
  const s = socket(origin);
  const [e] = await once(s, "error");
  assert.match(e.message, /401/);
}
try {
  let ready = false;
  for (let n = 0; n < 100; n++) {
    ready = await fetch(`${base}/ready`).then(
      (r) => r.ok,
      () => false,
    );
    if (ready) break;
    await delay(50);
  }
  assert.ok(ready);
  assert.equal((await (await fetch(`${base}/health`)).json()).sha, "probe");
  await denied("https://other.invalid");
  const a = socket();
  await once(a, "open");
  const welcome = once(a, "message");
  a.send(
    JSON.stringify({
      v: 0,
      type: "join",
      room: "orbit",
      name: "pilot",
      codec: "binary",
    }),
  );
  await welcome;
  const b = socket();
  await once(b, "open");
  await denied(base);
  const joinedB = once(b, "message");
  b.send(JSON.stringify({ v: 0, type: "join", room: "belt", name: "invalid" }));
  await joinedB;
  async function samples() {
    const rooms = await (await fetch(`${base}/api/performance`)).json();
    return rooms.rooms.find((r) => r.id === "orbit").samples;
  }
  await delay(1100);
  const before = await samples();
  const bad = once(b, "close");
  b.send("{");
  assert.equal((await bad)[0], 1007);
  await delay(1100);
  const after = (await samples()).slice(before.length);
  assert.ok(after.length > 0);
  const percentile = (a) =>
    a.toSorted((x, y) => x - y)[Math.ceil(a.length * 0.95) - 1];
  console.log(
    "Healthy room tick p95 ms before/after disconnect:",
    percentile(before).toFixed(3),
    percentile(after).toFixed(3),
  );
  await fetch(`${base}/api/rooms`, {
    method: "POST",
    body: JSON.stringify({ name: "Next", arena: "belt" }),
  });
  const rooms = await (await fetch(`${base}/api/rooms`)).json();
  const next = rooms.find((r) => r.name === "Next").id;
  const gone = socket();
  await once(gone, "open");
  const registered = once(gone, "message");
  gone.send(
    JSON.stringify({ v: 0, type: "join", room: next, name: "departed" }),
  );
  await registered;
  gone.terminate();
  for (let i = 0; i < 50; i++) {
    if ((await (await fetch(`${base}/metrics`)).json()).players === 1) break;
    await delay(20);
  }
  const m = await (await fetch(`${base}/metrics`)).json();
  assert.equal(m.players, 1);
  assert.equal(m.rejected.origin, 1);
  assert.equal(m.rejected.ip, 1);
  assert.equal(m.rejected.packet, 1);
  let shutdown = false;
  a.on("message", (data, binary) => {
    if (!binary && JSON.parse(data).type === "shutdown") shutdown = true;
  });
  const closed = once(a, "close");
  const start = performance.now();
  child.kill("SIGTERM");
  assert.equal((await closed)[0], 1001);
  assert.ok(shutdown);
  assert.equal((await done)[0], 0);
  const elapsed = performance.now() - start;
  assert.ok(elapsed < 10000);
  console.log("shutdown + 1001, exit 0 in", elapsed.toFixed(1), "ms");
} finally {
  if (child.exitCode === null) child.kill();
  await done;
  await rm(dir, { recursive: true, force: true });
}
