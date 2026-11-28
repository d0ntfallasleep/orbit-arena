import assert from "node:assert/strict";
import { test } from "vitest";
import { decode, encode } from "../codec.ts";
import { fixture } from "../fixture.ts";
test("Бінарні знімки зберігають поля з точністю float32 та кванта кута", () => {
  for (const frame of fixture().filter((_, i) => i % 55 === 0)) {
    const actual = decode(encode(frame));
    assert.deepEqual({ ...actual, entities: [] }, { ...frame, entities: [] });
    for (const [i, e] of actual.entities.entries()) {
      const source = frame.entities[i];
      for (const key of ["id", "slot", "shot", "kind", "hp", "thrust", "steer"])
        assert.equal(e[key], source[key]);
      for (const key of ["x", "y", "vx", "vy", "shield"])
        assert.ok(Math.abs(e[key] - source[key]) < 0.001);
      assert.ok(Math.abs(Math.sin((e.angle - source.angle) / 2)) < 0.00005);
    }
  }
});
test("Input: 8 байтів, little endian, заборона координат і битих пакетів", () => {
  const m = {
    v: 1,
    type: "input",
    seq: 0x12345678,
    turn: -1,
    thrust: true,
    fire: false,
  };
  assert.deepEqual(
    [...new Uint8Array(encode(m))],
    [1, 1, 120, 86, 52, 18, 255, 1],
  );
  assert.deepEqual(decode(encode(m)), m);
  assert.throws(() => encode({ ...m, x: 400 }));
  for (const b of [[], [2, 0], [1, 2, 1]])
    assert.throws(() => decode(Uint8Array.from(b)));
});
