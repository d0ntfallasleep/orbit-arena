import { expect, test } from "vitest";
import { fixture } from "../fixture.ts";
import { collisions } from "../sim/collision.ts";
import { Ship } from "../sim/ship.ts";
import { Vector2 } from "../sim/vector.ts";
import { World } from "../sim/world.ts";
const v = new Vector2(3, 4);
test.each([
  ["add", new Vector2(-1, 2), [2, 6]],
  ["sub", new Vector2(5, 2), [-2, 2]],
  ["scale", -2, [-6, -8]],
  ["rotate", 0, [3, 4]],
  ["normalize", undefined, [0.6, 0.8]],
])("%s зберігає вихідний вектор", (method, arg, [x, y]) => {
  const n = v[method](arg);
  expect(n.x).toBeCloseTo(x);
  expect(n.y).toBeCloseTo(y);
  expect(v).toEqual(new Vector2(3, 4));
});
test.each([
  [20, true],
  [24, true],
  [25, false],
  [959, true],
])("кола на відстані %i: %s", (x, hit) => {
  const w = new World();
  w.spawn(new Ship(new Vector2(0, 100)));
  w.spawn(new Ship(new Vector2(x, 100)));
  expect([...collisions(w)].length).toBe(Number(hit));
});
test("дискретні колізії можуть пропустити швидкий проліт", () => {
  const w = new World();
  const s = w.spawn(new Ship(new Vector2(100, 200)));
  const t = w.spawn(new Ship(new Vector2(60, 200)));
  t.pos = new Vector2(140, 200);
  expect([...collisions(w)]).toEqual([]);
  expect(s.hp).toBe(3);
});
test.each([1, 27, 900])("два світи seed=%i мають однакові знімки", (seed) =>
  expect(fixture(seed)).toEqual(fixture(seed)),
);
test("пул кулі скидає TTL, власника, seq і видає свіжий ID", () => {
  const w = new World();
  const a = w.spawn(new Ship(new Vector2(100, 100)));
  const b = w.spawn(new Ship(new Vector2(400, 100)));
  a.slot = 1;
  a.fire(w);
  const shot = [...w.ofKind("bullet")][0];
  const old = shot.id;
  shot.ttl = 0;
  w.step(1 / 30);
  b.fire(w);
  const next = [...w.ofKind("bullet")][0];
  expect(next).toBe(shot);
  expect(next.owner).toBe(b.id);
  expect(next.id).not.toBe(old);
  expect(next.ttl).toBe(1.6);
  expect(next.shot).toBe(0);
  expect(w.get(old)).toBeUndefined();
});
test("частинки повторно використовують позиції та починають з центру", () => {
  const w = new World();
  const a = w.spawn(new Ship(new Vector2(10, 10)));
  w.destroy(a);
  const effect = [...w.ofKind("explosion")][0];
  const p = effect.particles[0].pos;
  w.step(0.5);
  const b = w.spawn(new Ship(new Vector2(100, 100)));
  w.destroy(b);
  const reused = [...w.ofKind("explosion")][0];
  expect(reused).toBe(effect);
  expect(reused.particles[0].pos).toBe(p);
  expect(p).toEqual({ x: 0, y: 0 });
});
