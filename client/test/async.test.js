import assert from "node:assert/strict";
import { test, vi } from "vitest";
import { withRetry } from "../src/assets/loader.ts";
import { Lobby } from "../src/lobby/lobby.ts";
test("Третя спроба відновлює тимчасовий збій", async () => {
  let calls = 0;
  const value = await withRetry(
    () => {
      if (++calls < 3) throw new Error("network");
      return 42;
    },
    { baseMs: 1 },
  );
  assert.equal(value, 42);
  assert.equal(calls, 3);
});
test("404 завершується після першої спроби", async () => {
  let calls = 0;
  await assert.rejects(
    withRetry(() => {
      calls++;
      throw Object.assign(new Error("missing"), { status: 404 });
    }),
    /missing/,
  );
  assert.equal(calls, 1);
});
test("Скасування під час backoff зупиняє повтор", async () => {
  let calls = 0;
  const c = new AbortController();
  const job = withRetry(
    () => {
      calls++;
      throw new Error("offline");
    },
    { signal: c.signal, baseMs: 100 },
  );
  c.abort();
  await assert.rejects(job, { name: "AbortError" });
  assert.equal(calls, 1);
});
test("Вихід із лобі скасовує активний запит і його результат", async () => {
  let signal;
  vi.spyOn(globalThis, "fetch").mockImplementation(
    (_url, options) =>
      new Promise((_resolve, reject) => {
        signal = options.signal;
        signal.addEventListener("abort", () => reject(signal.reason), {
          once: true,
        });
      }),
  );
  const lobby = new Lobby();
  let events = 0;
  lobby.addEventListener("error", () => events++);
  lobby.addEventListener("rooms", () => events++);
  lobby.open();
  lobby.close();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.ok(signal.aborted);
  assert.equal(events, 0);
});
