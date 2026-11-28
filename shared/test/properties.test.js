import fc from "fast-check";
import { expect, test } from "vitest";
import { PacketError, decode, encode, jsonCodec } from "../codec.ts";
import { fixture } from "../fixture.ts";
import { parseClientMessage } from "../protocol.ts";
import { height, width } from "../sim/arena.ts";
import { integrate, newShip } from "../sim/ship.ts";
const input = fc.record({
  v: fc.constant(1),
  type: fc.constant("input"),
  seq: fc.integer({ min: 1, max: 0xffffffff }),
  thrust: fc.boolean(),
  fire: fc.boolean(),
  turn: fc.constantFrom(-1, 0, 1),
});
const base = fixture()[0];
const angle = fc.double({ min: -Math.PI, max: Math.PI, noNaN: true });
const options = { numRuns: 150, seed: 713 };
test("input повертається без втрат", () =>
  fc.assert(
    fc.property(input, (m) => {
      expect(decode(encode(m))).toEqual(m);
    }),
    options,
  ));
test("кут і координата знімка мають похибку свого формату", () =>
  fc.assert(
    fc.property(angle, fc.double({ min: 0, max: 960, noNaN: true }), (a, x) => {
      const entity = { ...base.entities[0], angle: a, x };
      const result = decode(encode({ ...base, entities: [entity] }))
        .entities[0];
      expect(result).toEqual({
        ...entity,
        x: Math.fround(x),
        angle: result.angle,
      });
      expect(Math.abs(result.angle - a)).toBeLessThanOrEqual(
        Math.PI / 65534 + 1e-12,
      );
    }),
    options,
  ));
test("розмір кадру визначений кількістю сутностей", () =>
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 128 }), (n) => {
      expect(
        encode({ ...base, entities: Array(n).fill(base.entities[0]) })
          .byteLength,
      ).toBe(18 + 33 * n);
    }),
    options,
  ));
test("довільні байти дають повідомлення або PacketError", () =>
  fc.assert(
    fc.property(fc.uint8Array(), (bytes) => {
      try {
        expect(["input", "snapshot"]).toContain(decode(bytes).type);
      } catch (e) {
        expect(e).toBeInstanceOf(PacketError);
      }
      expect(() => decode(Uint8Array.from([255, ...bytes]))).toThrow(
        PacketError,
      );
    }),
    options,
  ));
test("1000 кроків із довільними командами залишають корабель в арені", () =>
  fc.assert(
    fc.property(
      fc.array(input, { minLength: 10, maxLength: 40 }),
      (commands) => {
        let s = newShip();
        for (let i = 0; i < 1000; i++) {
          s = integrate(s, commands[i % commands.length], 1 / 30);
          if (!(s.x >= 0 && s.x < width && s.y >= 0 && s.y < height))
            return false;
        }
        return true;
      },
    ),
    options,
  ));
test("валідний ввід приймається, додана координата відхиляється", () =>
  fc.assert(
    fc.property(
      input,
      (m) =>
        parseClientMessage(JSON.stringify(m)).ok &&
        !parseClientMessage({ ...m, x: 1 }).ok,
    ),
    options,
  ));
test.each(["join", "leave", "ping", "chat"])(
  "v0 %s проходить JSON межу",
  (type) => {
    const fields = {
      join: { room: "orbit", name: "Test" },
      leave: {},
      ping: { t: 1 },
      chat: { text: "Hi" },
    };
    const msg = { v: 0, type, ...fields[type] };
    expect(parseClientMessage(JSON.stringify(msg)).value).toEqual(msg);
  },
);
test.each([
  ["seq", 0],
  ["seq", -1],
  ["seq", 2 ** 32],
  ["v", 0],
  ["turn", 3],
  ["turn", 0.5],
  ["thrust", 1],
  ["fire", "yes"],
  ["type", "move"],
  ["x", 0],
])("зіпсоване поле %s=%s", (key, value) => {
  const m = {
    v: 1,
    type: "input",
    seq: 1,
    turn: 0,
    thrust: false,
    fire: false,
    [key]: value,
  };
  expect(parseClientMessage(m).ok).toBe(false);
});
test.each(["input", "snapshot"])("JSON codec %s", (type) => {
  const msg =
    type === "input"
      ? { v: 1, type, seq: 1, turn: 0, thrust: false, fire: false }
      : base;
  expect(jsonCodec.decode(jsonCodec.encode(msg))).toEqual(msg);
});
