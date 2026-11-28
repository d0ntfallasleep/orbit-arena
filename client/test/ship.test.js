import assert from "node:assert/strict";
import { between, width } from "@orbit/shared/sim/arena.ts";
import { integrate, newShip } from "@orbit/shared/sim/ship.ts";
import { test, vi } from "vitest";
import { createLoop } from "../src/loop.ts";
const thrust = { thrust: true, turn: 0 };
test("Тяга прискорює корабель і залишає початковий стан цілим", () => {
  const initial = Object.freeze(newShip());
  const next = integrate(initial, thrust, 1 / 60);
  assert.ok(next.x > initial.x);
  assert.equal(next.y, initial.y);
  assert.equal(initial.vx, 0);
});
test("Перехід через край і коротка інтерполяція", () => {
  const ship = { ...newShip(), x: width - 1, vx: 260 };
  assert.ok(integrate(ship, thrust, 1 / 60).x < 5);
  assert.equal(between(width - 1, 1, 0.5, width), 0);
  assert.ok(Math.abs(between(2 * Math.PI - 0.1, 0.1, 0.5, 2 * Math.PI)) < 1e-9);
});
test("60 і 120 кадрів/с дають 300 однакових кроків за 5 секунд", (t) => {
  let callback;
  vi.spyOn(performance, "now").mockReturnValue(0);
  Object.defineProperty(globalThis, "requestAnimationFrame", {
    configurable: true,
    value: (fn) => {
      callback = fn;
      return 1;
    },
  });
  Object.defineProperty(globalThis, "cancelAnimationFrame", {
    configurable: true,
    value: () => {},
  });
  t.onTestFinished(() => {
    Reflect.deleteProperty(globalThis, "requestAnimationFrame");
    Reflect.deleteProperty(globalThis, "cancelAnimationFrame");
  });
  function flight(hz) {
    let ship = newShip();
    let steps = 0;
    const loop = createLoop({
      simulate(dt) {
        ship = integrate(ship, thrust, dt);
        steps++;
      },
      render() {},
    });
    loop.start();
    for (let i = 1; i <= 5 * hz; i++) callback((i * 1000) / hz);
    loop.stop();
    assert.equal(steps, 300);
    return ship;
  }
  assert.deepEqual(flight(60), flight(120));
});
