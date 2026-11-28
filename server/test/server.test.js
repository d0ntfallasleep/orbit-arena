import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseClientMessage } from "@orbit/shared/protocol.ts";
import { test } from "vitest";
import { config } from "../config.ts";
import { numberOfTokens } from "../protocol.ts";
import { replay } from "../replay.ts";
import { RoomManager } from "../rooms.ts";
test("Конфіг перевіряє порт і LOG_DIR", () => {
  for (const PORT of ["abc", "0", "65536", "3.5"])
    assert.throws(() => config({ PORT }));
  assert.throws(() => config({ LOG_DIR: " " }));
  assert.equal(config({ PORT: "3456" }).port, 3456);
});
test("Протокол v0 відхиляє невідому форму і порожній текст", () => {
  for (const bad of [
    null,
    {},
    { v: 1, type: "leave" },
    { v: 0, type: "move" },
    { v: 0, type: "chat", text: " " },
    { v: 0, type: "join", name: "A" },
  ])
    assert.equal(parseClientMessage(bad).ok, false);
  assert.deepEqual(
    parseClientMessage('{"v":0,"type":"chat","text":" hi "}').value,
    {
      v: 0,
      type: "chat",
      text: "hi",
    },
  );
});
test("Token bucket дозволяє сплеск і поступово поповнюється", () => {
  const b = { tokens: 20, time: 0 };
  for (let i = 0; i < 20; i++) assert.ok(numberOfTokens(b, 0));
  assert.equal(numberOfTokens(b, 0), false);
  assert.ok(numberOfTokens(b, 100));
});
test("Після останнього виходу лог доступний через async generator", async () => {
  const dir = await mkdtemp(join(tmpdir(), "orbit-test-"));
  try {
    const m = new RoomManager(dir);
    const room = m.create("Орбіта", "orbit");
    const id = room.join({}, "A");
    room.chat(id, "Привіт");
    room.leave(id);
    assert.equal(m.rooms.size, 0);
    await m.close();
    const types = [];
    for await (const e of replay(join(dir, `${room.replayId}.ndjson`)))
      types.push(e.type);
    assert.deepEqual(types, ["join", "chat", "leave"]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
