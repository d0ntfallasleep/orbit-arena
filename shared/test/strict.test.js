import assert from "node:assert/strict";
import { test } from "vitest";
import { decode, encode } from "../codec.ts";
import { fixture, hash } from "../fixture.ts";
import { parseClientMessage } from "../protocol.ts";
test("Хеш відповідає опублікованій lab-05", () =>
  assert.equal(hash(), "12ede802"));
test("Пошкоджений JSON повертає Result, без винятку", () => {
  for (const bad of [
    "{",
    null,
    { v: 1, type: "input", seq: 7, turn: 2, thrust: false, fire: false },
  ])
    assert.equal(parseClientMessage(bad).ok, false);
});
test("Знімок відхиляє некоректні прапорці, HP, кут та нечислову координату", () => {
  const sample = fixture()[0];
  for (const corrupt of [
    (v) => v.setUint8(18 + 32, 4),
    (v) => v.setUint8(18 + 29, 9),
    (v) => v.setInt16(18 + 27, -32768, true),
    (v) => v.setFloat32(18 + 11, Number.NaN, true),
  ]) {
    const b = encode(sample);
    corrupt(new DataView(b));
    assert.throws(() => decode(b));
  }
});
