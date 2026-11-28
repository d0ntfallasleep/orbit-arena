import { integrate, newShip } from "@orbit/shared/sim/ship.ts";
import { expect, test, vi } from "vitest";
import { createLoop } from "../src/loop.ts";
import { reconcile } from "../src/net/reconcile.ts";
const cmds = [1, 2, 3].map((seq) => ({
  seq,
  thrust: true,
  turn: 0,
  fire: false,
  type: "input",
  v: 1,
}));
test.each([0, 1, 2, 3, 4])("звірка відтворює команди після ack=%i", (ack) => {
  const base = Object.freeze(newShip());
  const expected = cmds
    .slice(ack)
    .reduce((s, c) => integrate(s, c, 1 / 30), base);
  expect(reconcile(base, cmds, ack)).toEqual(expected);
});
test("акумулятор наздоганяє кроки, stop знімає таймер", () => {
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
  try {
    const simulate = vi.fn();
    const loop = createLoop({
      step: 0.02,
      mode: "interval",
      simulate,
      render: vi.fn(),
    });
    loop.start();
    loop.start();
    vi.advanceTimersByTime(160);
    expect(simulate).toHaveBeenCalledTimes(8);
    loop.stop();
    vi.advanceTimersByTime(160);
    expect(simulate).toHaveBeenCalledTimes(8);
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
